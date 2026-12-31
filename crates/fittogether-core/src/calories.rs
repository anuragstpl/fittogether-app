//! The personalised calorie plan: BMI, basal rate (Mifflin-St Jeor), daily energy use,
//! how much to lose and by when, the daily deficit and three ways to make it. Worked out
//! behind the scenes from onboarding; the screens only show the friendly numbers.
//!
//! Exercise is never counted twice: the daily energy use already includes the activity
//! level the person chose, so "burn" in a scenario means movement on top of that.

use crate::date::Date;
use crate::profile::{Condition, HealthProfile, Sex};
use serde::Serialize;

/// Rounded to `places` decimals as f64, so the numbers reach the screens without f32 noise.
fn r(v: f32, places: i32) -> f64 {
    let m = 10f64.powi(places);
    (v as f64 * m).round() / m
}

/// Calories in a pound of body fat, the usual rule of thumb (500 a day ≈ 1 lb a week).
const KCAL_PER_LB: f32 = 3500.0;
const KG_PER_LB: f32 = 0.453_592;

#[derive(Clone, Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Scenario {
    /// "more" (eat more, move more), "balanced" or "less" (eat less, move less).
    pub key: &'static str,
    pub title: &'static str,
    pub eat: u32,
    pub burn: u32,
}

#[derive(Clone, Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct CaloriePlan {
    /// "lose", "gain", "maintain", or "none" when the plan can't be worked out safely.
    pub kind: &'static str,
    pub bmi: Option<f64>,
    pub bmi_label: Option<&'static str>,
    pub bmr: u32,
    pub tdee: u32,
    pub target_kg: Option<f64>,
    pub target_bmi: Option<f64>,
    /// Kilograms to lose (positive) or gain (negative).
    pub change_kg: f64,
    pub weeks: Option<f64>,
    pub per_week_kg: f64,
    /// Daily deficit in calories (negative: a surplus to gain).
    pub deficit: i32,
    /// Calories to eat a day with no extra exercise (the "eat less" way).
    pub calories: u32,
    /// The lowest daily intake we will suggest without medical supervision.
    pub floor: u32,
    /// The date asked for is achievable at a healthy pace.
    pub realistic: bool,
    /// When the plan is based on a different date than asked (or none was given).
    pub suggested_date: Option<Date>,
    /// The date the numbers are worked out for.
    pub plan_date: Option<Date>,
    pub scenarios: Vec<Scenario>,
    /// Plain-language messages: why a date changed, target notes, safety guidance.
    pub notes: Vec<String>,
}

pub fn bmi(kg: f32, cm: f32) -> f32 {
    let m = cm / 100.0;
    kg / (m * m)
}

pub fn bmi_label(b: f32) -> &'static str {
    match b {
        b if b < 18.5 => "Below the healthy range",
        b if b < 25.0 => "Healthy range",
        b if b < 30.0 => "Above the healthy range",
        _ => "Well above the healthy range",
    }
}

/// Mifflin-St Jeor basal metabolic rate. Without a sex we use the midpoint of the two.
pub fn bmr(kg: f32, cm: f32, age: u32, sex: Option<Sex>) -> f32 {
    let s = match sex {
        Some(Sex::Male) => 5.0,
        Some(Sex::Female) => -161.0,
        None => -78.0,
    };
    10.0 * kg + 6.25 * cm - 5.0 * age as f32 + s
}

fn floor_for(sex: Option<Sex>) -> u32 {
    match sex {
        Some(Sex::Male) => 1500,
        Some(Sex::Female) => 1200,
        None => 1350,
    }
}

fn round10(v: f32) -> i32 {
    ((v / 10.0).round() * 10.0) as i32
}

/// The three ways to make a daily deficit `d` from maintenance `tdee`, never eating below `floor`.
pub fn scenarios(tdee: u32, d: u32, floor: u32) -> Vec<Scenario> {
    let ways: [(&'static str, &'static str, f32); 3] = [("more", "Eat more, move more", 0.6), ("balanced", "Balanced approach", 0.3), ("less", "Eat less, move less", 0.0)];
    ways.iter()
        .map(|&(key, title, share)| {
            let mut burn = round10(d as f32 * share).max(0) as u32;
            let mut eat = (tdee as i32 - (d as i32 - burn as i32)).max(0) as u32;
            if eat < floor {
                // Make up the gap with movement instead of eating less than is safe.
                burn += floor - eat;
                eat = floor;
            }
            Scenario { key, title, eat: round10(eat as f32) as u32, burn: round10(burn as f32) as u32 }
        })
        .collect()
}

/// Safety guidance that depends on health and eating choices (shown even without body data).
pub fn safety(p: &HealthProfile, losing: bool) -> Vec<String> {
    let mut notes = Vec::new();
    let fasting = p.eats(crate::profile::Diet::IntermittentFasting);
    let pregnant = p.has(Condition::Pregnancy);
    if p.has(Condition::Type2Diabetes) {
        notes.push("If you take insulin or medicines that lower blood sugar, talk to your doctor before cutting calories or fasting: both can cause lows.".into());
    }
    if p.has(Condition::HighBloodPressure) {
        notes.push("Some blood pressure medicines change how your heart rate responds to exercise. Go by how hard it feels, and check with your doctor before big changes.".into());
    }
    if p.has(Condition::Thyroid) {
        notes.push("Thyroid conditions can change your energy needs. Ask your doctor before a big calorie change.".into());
    }
    if fasting && (pregnant || p.has(Condition::Type2Diabetes)) {
        notes.push("Fasting isn't advised without your doctor's OK when you're pregnant or managing diabetes.".into());
    }
    if losing {
        notes.push("Under 1,200 calories a day (1,500 for men) should only be done with medical supervision, so we never suggest less.".into());
    }
    notes
}

/// The whole plan for a person on `today`.
pub fn plan(p: &HealthProfile, today: Date) -> CaloriePlan {
    let mut notes: Vec<String> = Vec::new();
    let empty = |kind: &'static str, notes: Vec<String>| CaloriePlan {
        kind,
        bmi: None,
        bmi_label: None,
        bmr: 0,
        tdee: 0,
        target_kg: None,
        target_bmi: None,
        change_kg: 0.0,
        weeks: None,
        per_week_kg: 0.0,
        deficit: 0,
        calories: 0,
        floor: floor_for(p.sex),
        realistic: true,
        suggested_date: None,
        plan_date: None,
        scenarios: vec![],
        notes,
    };
    let (Some(kg), Some(cm), Some(age)) = (p.weight_kg, p.height_cm, p.age) else {
        let mut n = vec!["Add your age, height and weight to see your daily calories.".to_string()];
        n.extend(safety(p, false));
        return empty("none", n);
    };
    if age < 18 {
        let mut n = vec!["Calorie targets here are for adults. If you're under 18, ask your doctor what's right for you.".to_string()];
        n.extend(safety(p, false));
        return empty("none", n);
    }
    let b = bmi(kg, cm);
    let basal = bmr(kg, cm, age, p.sex);
    let tdee = (basal * p.level().factor()).round() as u32;
    let floor = floor_for(p.sex);
    let m2 = (cm / 100.0) * (cm / 100.0);

    // The target: a weight, or a BMI turned into a weight.
    let mut target = p.target_kg.or(p.target_bmi.map(|t| t * m2));
    if let Some(t) = target {
        let t_bmi = t / m2;
        if t_bmi < 18.5 {
            notes.push("That target is below the healthy weight range for your height, so we've planned for the bottom of the healthy range instead.".into());
            target = Some((18.5 * m2 * 10.0).ceil() / 10.0);
        }
    }
    let mut plan = empty("maintain", vec![]);
    plan.bmi = Some(r(b, 1));
    plan.bmi_label = Some(bmi_label(b));
    plan.bmr = basal.round() as u32;
    plan.tdee = tdee;
    plan.calories = tdee;
    plan.target_kg = target.map(|t| r(t, 1));
    plan.target_bmi = target.map(|t| r(t / m2, 1));

    let pregnant = p.has(Condition::Pregnancy);
    let change = target.map(|t| kg - t).unwrap_or(0.0);
    plan.change_kg = r(change, 1);

    if pregnant {
        notes.push("During pregnancy and after giving birth, a calorie deficit isn't advised. Your daily calories are set to maintain, and your doctor or midwife can tell you what you need.".into());
    } else if change >= 0.5 {
        // Losing weight.
        plan.kind = "lose";
        let lb = change / KG_PER_LB;
        let max_lb_week = (0.01 * kg / KG_PER_LB).min(2.0);
        // The most we suggest coming from food alone, so the "eat less" way stays above the floor.
        let food_room = tdee.saturating_sub(floor) as f32;
        let comfy_lb_week = (food_room.min(750.0) * 7.0 / KCAL_PER_LB).clamp(0.25, 1.5).min(max_lb_week);
        let asked_weeks = p.target_date.map(|d| d.since(today) as f32 / 7.0).filter(|w| *w > 0.0);
        let (weeks, realistic) = match asked_weeks {
            Some(w) if lb / w <= max_lb_week && (lb / w) * KCAL_PER_LB / 7.0 <= food_room + 500.0 => (w, true),
            Some(w) => {
                let rate = lb / w;
                notes.push(format!(
                    "Reaching your goal by your date would mean losing about {:.1} lb a week, faster than is healthy. We've planned a steadier pace instead.",
                    rate
                ));
                ((lb / comfy_lb_week).ceil(), false)
            }
            None => {
                if p.target_date.is_some() {
                    notes.push("Your goal date has already passed, so we've picked a new one at a healthy pace.".into());
                }
                ((lb / comfy_lb_week.min(1.0)).ceil(), p.target_date.is_none())
            }
        };
        let weeks = weeks.max(1.0);
        let lb_week = lb / weeks;
        let deficit = round10(lb_week * KCAL_PER_LB / 7.0).max(0) as u32;
        plan.weeks = Some(r(weeks.round(), 0));
        plan.per_week_kg = r(lb_week * KG_PER_LB, 2);
        plan.deficit = deficit as i32;
        plan.realistic = realistic;
        let date = if realistic { p.target_date } else { None }.unwrap_or_else(|| today.add((weeks * 7.0).round() as i64));
        plan.plan_date = Some(date);
        if !realistic || p.target_date.is_none() {
            plan.suggested_date = Some(date);
        }
        plan.scenarios = scenarios(tdee, deficit, floor);
        plan.calories = plan.scenarios.iter().find(|s| s.key == "less").map(|s| s.eat).unwrap_or(tdee);
    } else if change <= -0.5 {
        // Gaining (building muscle, getting back to a healthy weight): a small surplus.
        plan.kind = "gain";
        let gain = -change;
        let kg_week = 0.25;
        let weeks = p.target_date.map(|d| d.since(today) as f32 / 7.0).filter(|w| *w > 0.0).unwrap_or((gain / kg_week).ceil()).max(1.0);
        let rate = (gain / weeks).min(0.5);
        let surplus = round10((rate / KG_PER_LB) * KCAL_PER_LB / 7.0).clamp(150, 500);
        plan.weeks = Some(r(weeks.round(), 0));
        plan.per_week_kg = -r(rate, 2);
        plan.deficit = -surplus;
        plan.calories = (tdee as i32 + surplus) as u32;
        plan.plan_date = Some(p.target_date.filter(|d| d.since(today) > 0).unwrap_or_else(|| today.add((weeks * 7.0) as i64)));
        if p.target_date.map(|d| d.since(today) <= 0).unwrap_or(true) {
            plan.suggested_date = plan.plan_date;
        }
        notes.push("Gain slowly with plenty of protein and strength training, so most of it is muscle.".into());
    }

    notes.extend(safety(p, plan.kind == "lose"));
    plan.notes = notes;
    plan
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::profile::{ActivityLevel, Diet};

    fn d(s: &str) -> Date {
        Date::parse(s).unwrap()
    }

    #[test]
    fn the_docs_example_scenarios() {
        // Maintenance 2,200 and a 500 deficit, as in the feedback document.
        let s = scenarios(2200, 500, 1200);
        assert_eq!((s[0].eat, s[0].burn), (2000, 300));
        assert_eq!((s[1].eat, s[1].burn), (1850, 150));
        assert_eq!((s[2].eat, s[2].burn), (1700, 0));
    }

    #[test]
    fn never_below_the_floor() {
        let s = scenarios(1500, 600, 1200);
        assert!(s.iter().all(|x| x.eat >= 1200));
        // Eat-less can't drop to 900: the rest comes from moving more.
        assert_eq!(s[2].eat, 1200);
        assert_eq!(s[2].burn, 300);
    }

    #[test]
    fn mifflin_st_jeor() {
        // 30-year-old woman, 165 cm, 70 kg: 10*70 + 6.25*165 - 5*30 - 161 = 1420.25
        assert!((bmr(70.0, 165.0, 30, Some(Sex::Female)) - 1420.25).abs() < 0.01);
        assert!((bmr(80.0, 180.0, 40, Some(Sex::Male)) - 1730.0).abs() < 0.01);
        assert!((bmi(70.0, 165.0) - 25.71).abs() < 0.01);
    }

    fn jess() -> HealthProfile {
        HealthProfile {
            age: Some(35),
            sex: Some(Sex::Female),
            height_cm: Some(165.0),
            weight_kg: Some(81.6), // 180 lb
            activity_level: Some(ActivityLevel::Light),
            target_kg: Some(72.6), // 160 lb
            target_date: Some(d("2027-06-30")),
            ..Default::default()
        }
    }

    #[test]
    fn a_realistic_goal() {
        let p = plan(&jess(), d("2027-01-01"));
        assert_eq!(p.kind, "lose");
        assert!(p.realistic);
        // 20 lb over 25.7 weeks ≈ 0.78 lb a week ≈ 390 a day.
        assert!((p.change_kg - 9.0).abs() < 0.11, "{}", p.change_kg);
        assert_eq!(p.weeks, Some(26.0));
        assert!((380..=400).contains(&p.deficit), "{}", p.deficit);
        assert_eq!(p.tdee, (bmr(81.6, 165.0, 35, Some(Sex::Female)) * 1.375).round() as u32);
        assert_eq!(p.calories, p.scenarios[2].eat);
        assert_eq!(p.plan_date, Some(d("2027-06-30")));
        assert!(p.suggested_date.is_none());
    }

    #[test]
    fn an_unrealistic_date_gets_a_better_one() {
        let mut j = jess();
        j.target_date = Some(d("2027-01-29")); // 20 lb in 4 weeks
        let p = plan(&j, d("2027-01-01"));
        assert!(!p.realistic);
        let new = p.suggested_date.unwrap();
        assert!(new.since(d("2027-01-01")) >= 7 * 13, "{new}");
        assert!(p.per_week_kg <= 0.69);
        assert!(p.notes[0].contains("faster than is healthy"));
        assert!(p.scenarios.iter().all(|s| s.eat >= 1200));
    }

    #[test]
    fn target_bmi_and_unhealthy_targets() {
        let mut j = jess();
        j.target_kg = None;
        j.target_bmi = Some(24.0);
        let p = plan(&j, d("2027-01-01"));
        assert!((p.target_kg.unwrap() - 65.3).abs() < 0.1);
        j.target_bmi = Some(16.0);
        let p = plan(&j, d("2027-01-01"));
        assert!((p.target_bmi.unwrap() - 18.5).abs() < 0.05, "{:?}", p.target_bmi);
        assert!(p.notes.iter().any(|n| n.contains("healthy weight range")));
    }

    #[test]
    fn no_target_maintains_and_minors_get_no_numbers() {
        let mut j = jess();
        j.target_kg = None;
        let p = plan(&j, d("2027-01-01"));
        assert_eq!(p.kind, "maintain");
        assert_eq!(p.calories, p.tdee);
        j.age = Some(16);
        assert_eq!(plan(&j, d("2027-01-01")).kind, "none");
    }

    #[test]
    fn pregnancy_and_diabetes_safety() {
        let mut j = jess();
        j.conditions = vec![Condition::Pregnancy];
        let p = plan(&j, d("2027-01-01"));
        assert_eq!(p.kind, "maintain");
        j.conditions = vec![Condition::Type2Diabetes];
        j.diets = vec![Diet::IntermittentFasting];
        let p = plan(&j, d("2027-01-01"));
        assert!(p.notes.iter().any(|n| n.contains("insulin")));
        assert!(p.notes.iter().any(|n| n.contains("Fasting isn't advised")));
    }

    #[test]
    fn gaining_uses_a_small_surplus() {
        let mut j = jess();
        j.weight_kg = Some(55.0);
        j.target_kg = Some(60.0);
        j.target_date = None;
        let p = plan(&j, d("2027-01-01"));
        assert_eq!(p.kind, "gain");
        assert!(p.deficit < 0 && p.deficit >= -500);
        assert!(p.calories > p.tdee);
    }
}
