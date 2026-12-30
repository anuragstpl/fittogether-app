//! Rings, streaks and totals, worked out the same way on every screen.

use crate::date::Date;
use serde::{Deserialize, Serialize};

/// One person's log for one day, as stored on their account.
#[derive(Clone, Debug, Serialize, Deserialize, Default, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct DayLog {
    pub day: Option<Date>,
    pub workout_minutes: u32,
    pub workout_done: bool,
    pub workout_name: Option<String>,
    pub steps: u32,
    pub water_ml: u32,
    pub meals_logged: u32,
    pub rest_day: bool,
}

#[derive(Clone, Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Rings {
    pub workout: f32,
    pub steps: f32,
    pub water: f32,
    /// The three averaged: what the crew sees as "today %".
    pub overall: f32,
    pub label: String,
}

fn frac(v: u32, goal: u32) -> f32 {
    if goal == 0 {
        1.0
    } else {
        (v as f32 / goal as f32).min(1.0)
    }
}

/// Today's rings. A planned rest day fills the workout ring.
pub fn rings(log: &DayLog, workout_goal_min: u32, steps_goal: u32, water_goal_ml: u32) -> Rings {
    let workout = if log.rest_day || log.workout_done { 1.0 } else { frac(log.workout_minutes, workout_goal_min) };
    let steps = frac(log.steps, steps_goal);
    let water = frac(log.water_ml, water_goal_ml);
    let overall = (workout * 2.0 + steps + water) / 4.0;
    let label = if log.rest_day {
        "Rest".to_string()
    } else if log.workout_done {
        "Done".to_string()
    } else {
        format!("{}%", (overall * 100.0).round() as u32)
    };
    Rings { workout, steps, water, overall, label }
}

/// A day counts towards the streak when a workout was done, a rest day was taken as
/// planned, or the person moved at least 4,000 steps.
pub fn active(log: &DayLog) -> bool {
    log.workout_done || log.rest_day || log.steps >= 4000
}

/// Consecutive active days ending today (or yesterday, if today isn't done yet).
pub fn streak(logs: &[DayLog], today: Date) -> u32 {
    let is_active = |d: Date| logs.iter().any(|l| l.day == Some(d) && active(l));
    let mut d = if is_active(today) { today } else { today.add(-1) };
    let mut n = 0;
    while is_active(d) && n < 3650 {
        n += 1;
        d = d.add(-1);
    }
    n
}

/// Each member's daily activity counts for a crew streak only if everyone was active.
pub fn crew_streak(members: &[Vec<DayLog>], today: Date) -> u32 {
    if members.is_empty() {
        return 0;
    }
    let all = |d: Date| members.iter().all(|logs| logs.iter().any(|l| l.day == Some(d) && active(l)));
    let mut d = if all(today) { today } else { today.add(-1) };
    let mut n = 0;
    while all(d) && n < 3650 {
        n += 1;
        d = d.add(-1);
    }
    n
}

#[derive(Clone, Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Totals {
    pub workouts: u32,
    pub minutes: u32,
    pub steps: u64,
}

pub fn totals(logs: &[DayLog], from: Date, to: Date) -> Totals {
    let mut t = Totals { workouts: 0, minutes: 0, steps: 0 };
    for l in logs.iter().filter(|l| l.day.is_some_and(|d| d >= from && d <= to)) {
        if l.workout_done {
            t.workouts += 1;
        }
        t.minutes += l.workout_minutes;
        t.steps += l.steps as u64;
    }
    t
}

/// Week-by-week minutes, oldest first, for the progress chart.
pub fn weekly_minutes(logs: &[DayLog], last_monday: Date, weeks: u32) -> Vec<u32> {
    (0..weeks)
        .rev()
        .map(|i| {
            let start = last_monday.add(-(7 * i as i64));
            totals(logs, start, start.add(6)).minutes
        })
        .collect()
}

/// A day's 7-square week view: 2 = done, 1 = partly, 0 = missed or rest.
pub fn week_squares(logs: &[DayLog], monday: Date) -> Vec<u8> {
    (0..7)
        .map(|i| {
            let d = monday.add(i);
            match logs.iter().find(|l| l.day == Some(d)) {
                Some(l) if l.workout_done => 2,
                Some(l) if l.workout_minutes > 0 || l.steps >= 4000 => 1,
                _ => 0,
            }
        })
        .collect()
}

/// "On track" if progress is at least the share of time gone, with a little slack.
pub fn on_track(done: f64, target: f64, start: Date, end: Date, today: Date) -> bool {
    if target <= 0.0 {
        return true;
    }
    let span = end.since(start).max(1) as f64;
    let gone = (today.since(start) as f64 / span).clamp(0.0, 1.0);
    done / target + 0.05 >= gone
}

#[cfg(test)]
mod tests {
    use super::*;

    fn d(s: &str) -> Date {
        Date::parse(s).unwrap()
    }

    fn log(day: &str, done: bool, minutes: u32, steps: u32) -> DayLog {
        DayLog { day: Some(d(day)), workout_done: done, workout_minutes: minutes, steps, ..Default::default() }
    }

    #[test]
    fn rings_and_labels() {
        let r = rings(&DayLog { workout_minutes: 20, steps: 6240, water_ml: 1200, ..Default::default() }, 35, 8000, 2000);
        assert!((r.workout - 0.571).abs() < 0.01);
        assert!((r.steps - 0.78).abs() < 0.01);
        assert!((r.water - 0.6).abs() < 0.01);
        assert_eq!(r.label, "63%");
        let rest = rings(&DayLog { rest_day: true, ..Default::default() }, 35, 8000, 2000);
        assert_eq!(rest.label, "Rest");
        assert_eq!(rest.workout, 1.0);
    }

    #[test]
    fn streak_counts_back_from_today_or_yesterday() {
        let logs = vec![log("2026-12-27", true, 30, 0), log("2026-12-28", false, 0, 5000), log("2026-12-29", true, 40, 0)];
        assert_eq!(streak(&logs, d("2026-12-30")), 3, "today not done yet: counts to yesterday");
        let mut more = logs.clone();
        more.push(log("2026-12-30", true, 35, 0));
        assert_eq!(streak(&more, d("2026-12-30")), 4);
        assert_eq!(streak(&logs, d("2027-01-02")), 0);
    }

    #[test]
    fn crew_streak_needs_everyone() {
        let a = vec![log("2026-12-28", true, 30, 0), log("2026-12-29", true, 30, 0)];
        let b = vec![log("2026-12-29", true, 30, 0)];
        assert_eq!(crew_streak(&[a.clone(), b], d("2026-12-30")), 1);
        assert_eq!(crew_streak(&[a], d("2026-12-30")), 2);
        assert_eq!(crew_streak(&[], d("2026-12-30")), 0);
    }

    #[test]
    fn totals_weeks_and_squares() {
        let logs = vec![log("2026-12-28", true, 32, 0), log("2026-12-29", false, 20, 0), log("2026-12-30", false, 28, 0), log("2026-12-21", true, 50, 0)];
        let t = totals(&logs, d("2026-12-28"), d("2027-01-03"));
        assert_eq!((t.workouts, t.minutes), (1, 80));
        assert_eq!(weekly_minutes(&logs, d("2026-12-28"), 2), vec![50, 80]);
        assert_eq!(week_squares(&logs, d("2026-12-28")), vec![2, 1, 1, 0, 0, 0, 0]);
    }

    #[test]
    fn crew_goal_on_track() {
        assert!(on_track(312.0, 500.0, d("2026-12-01"), d("2027-03-31"), d("2026-12-30")));
        assert!(!on_track(50.0, 500.0, d("2026-12-01"), d("2027-03-31"), d("2027-02-15")));
    }
}
