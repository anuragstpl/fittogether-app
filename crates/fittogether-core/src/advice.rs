//! Everything the "For you" screen shows, built from the health profile.

use crate::date::Date;
use crate::meals::{self, MealPick, Target};
use crate::moves::{self, Swap, STOP_SIGNS};
use crate::profile::{Condition, Diet, HealthProfile};
use serde::Serialize;

#[derive(Clone, Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Chip {
    pub label: String,
    /// "health" chips are tinted coral, "food" chips teal.
    pub kind: &'static str,
}

#[derive(Clone, Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct TipGroup {
    pub title: String,
    pub tips: Vec<&'static str>,
    pub swaps: Vec<Swap>,
}

#[derive(Clone, Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Advice {
    pub planned_around: Vec<Chip>,
    pub targets: Vec<Target>,
    pub meals: Vec<MealPick>,
    pub movement: Vec<TipGroup>,
    /// Safety notes for this person's health and eating choices.
    pub cautions: Vec<String>,
    pub warning: &'static str,
    pub disclaimer: &'static str,
}

pub const DISCLAIMER: &str = "General guidance from public health advice, not medical advice. Talk to your doctor before big changes.";

pub fn for_you(p: &HealthProfile, day: Date) -> Advice {
    let mut chips: Vec<Chip> = p.sorted_conditions().iter().map(|c| Chip { label: c.label().into(), kind: "health" }).collect();
    for d in p.all_diets() {
        if d != Diet::Everything {
            chips.push(Chip { label: d.label().into(), kind: "food" });
        }
    }
    for a in p.all_allergens() {
        chips.push(Chip { label: format!("No {}", a.label()), kind: "food" });
    }
    for w in p.other_allergy_words() {
        chips.push(Chip { label: format!("No {w}"), kind: "food" });
    }
    let mut movement = Vec::new();
    for c in p.sorted_conditions() {
        let title = match c {
            Condition::KneePain => "Knee-friendly swaps".to_string(),
            Condition::LowerBackPain => "Back-friendly swaps".to_string(),
            Condition::Pregnancy => "During pregnancy".to_string(),
            other => format!("With {}", lower_first(other.label())),
        };
        movement.push(TipGroup { title, tips: moves::tips(c).to_vec(), swaps: moves::swaps_for(c, p) });
    }
    let mut goal_tips: Vec<&'static str> = Vec::new();
    if p.wants("lose") || p.wants("burn_fat") {
        goal_tips.push("Steady cardio plus strength work burns fat while keeping muscle.");
    }
    if p.wants("build_muscle") || p.wants("strong") || p.wants("toned") {
        goal_tips.push("Add a little weight or a few reps each week, and eat protein at every meal.");
    }
    if p.wants("firmness") {
        goal_tips.push("Strength training and slow, steady weight loss can help your body look and feel firmer. Exercise can't remove loose skin.");
    }
    if p.wants("blood_sugar") {
        goal_tips.push("A 10 to 15 minute walk after meals and regular strength training both help steady blood sugar.");
    }
    if !p.areas.is_empty() && !p.areas.iter().any(|a| a == "full") {
        goal_tips.push("Focus areas get extra moves, but fat can't be burned from one spot: the whole plan does that.");
    }
    if !goal_tips.is_empty() {
        movement.insert(0, TipGroup { title: "For your goals".into(), tips: goal_tips, swaps: vec![] });
    }
    if movement.is_empty() {
        movement.push(TipGroup {
            title: "Good habits".into(),
            tips: vec!["Warm up for 5 minutes before every workout.", "Aim for 150 minutes of moderate activity a week.", "Two strength sessions a week keep muscles and bones strong."],
            swaps: vec![],
        });
    }
    let mut cautions: Vec<String> = crate::calories::plan(p, day).notes.into_iter().filter(|n| is_safety(n)).collect();
    if p.eats(Diet::Organic) {
        cautions.push("Choose organic produce and meat where you can: the meals work either way.".into());
    }
    Advice { planned_around: chips, targets: meals::targets(p, day), meals: meals::day_plan(p, day), movement, cautions, warning: STOP_SIGNS, disclaimer: DISCLAIMER }
}

/// Calorie-plan notes that are safety guidance (not the plan's date or target messages).
fn is_safety(n: &str) -> bool {
    ["doctor", "medical supervision", "pregnancy", "Fasting"].iter().any(|w| n.contains(w))
}

fn lower_first(s: &str) -> String {
    if s == "PCOS" {
        return s.into();
    }
    let mut c = s.chars();
    match c.next() {
        Some(f) => f.to_lowercase().collect::<String>() + c.as_str(),
        None => String::new(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::profile::Allergen;

    #[test]
    fn alex_gets_the_screen_from_the_design() {
        let p = HealthProfile {
            weight_kg: Some(72.0),
            conditions: vec![Condition::KneePain, Condition::HighBloodPressure],
            diet: Diet::Vegetarian,
            allergies: vec![Allergen::Peanuts],
            ..Default::default()
        };
        let a = for_you(&p, Date::new(2026, 12, 30).unwrap());
        let labels: Vec<_> = a.planned_around.iter().map(|c| c.label.as_str()).collect();
        assert_eq!(labels, ["High blood pressure", "Knee pain", "Vegetarian", "No peanuts"]);
        assert_eq!(a.meals.len(), 4);
        assert_eq!(a.movement[0].title, "With high blood pressure");
        assert_eq!(a.movement[1].title, "Knee-friendly swaps");
        assert!(!a.movement[1].swaps.is_empty());
        assert!(a.cautions.iter().any(|c| c.contains("blood pressure medicines")));
        assert!(a.warning.contains("chest pain"));
    }

    #[test]
    fn no_conditions_still_gives_advice() {
        let a = for_you(&HealthProfile::default(), Date::new(2027, 1, 1).unwrap());
        assert!(a.planned_around.is_empty());
        assert_eq!(a.movement.len(), 1);
        assert_eq!(a.meals.len(), 4);
    }

    #[test]
    fn goals_diets_and_areas_shape_the_advice() {
        let p = HealthProfile {
            goals: vec!["firmness".into(), "blood_sugar".into()],
            areas: vec!["abs".into()],
            diets: vec![Diet::Keto, Diet::Organic],
            allergies_other: "mushrooms".into(),
            ..Default::default()
        };
        let a = for_you(&p, Date::new(2027, 1, 1).unwrap());
        let labels: Vec<_> = a.planned_around.iter().map(|c| c.label.as_str()).collect();
        assert!(labels.contains(&"Keto") && labels.contains(&"No mushrooms"), "{labels:?}");
        assert_eq!(a.movement[0].title, "For your goals");
        assert!(a.movement[0].tips.iter().any(|t| t.contains("can't remove loose skin")));
        assert!(a.movement[0].tips.iter().any(|t| t.contains("can't be burned from one spot")));
        assert!(a.cautions.iter().any(|c| c.contains("organic")));
    }
}
