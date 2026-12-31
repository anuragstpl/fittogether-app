//! Ready-made plans a crew can start from. A plan is a week of sessions; running plans
//! grow a little each week.

use crate::moves::Move;
use serde::Serialize;

#[derive(Clone, Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Session {
    pub title: String,
    pub minutes: u32,
    pub moves: Vec<Move>,
}

#[derive(Clone, Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Template {
    pub id: &'static str,
    pub name: &'static str,
    pub weeks: u32,
    pub days_per_week: u32,
    pub level: &'static str,
    pub category: &'static str,
    pub summary: &'static str,
}

pub const TEMPLATES: &[Template] = &[
    Template { id: "c25k", name: "Couch to 5K", weeks: 8, days_per_week: 3, level: "Beginner", category: "run", summary: "8 weeks · 3 days a week" },
    Template { id: "10k", name: "Spring 10K", weeks: 8, days_per_week: 4, level: "Intermediate", category: "run", summary: "8 weeks · 4 days a week" },
    Template { id: "strength", name: "Strength basics", weeks: 6, days_per_week: 3, level: "Beginner", category: "strength", summary: "6 weeks · 3 days a week" },
    Template { id: "knees", name: "Kind to knees", weeks: 6, days_per_week: 3, level: "All levels", category: "low", summary: "6 weeks · 3 days · no jumping" },
    Template { id: "back", name: "Back care flow", weeks: 4, days_per_week: 5, level: "All levels", category: "mobility", summary: "4 weeks · 15 min a day" },
];

fn mv(n: &str, d: impl Into<String>) -> Move {
    Move { name: n.into(), dose: d.into(), part: None }
}

pub(crate) fn part(n: &str, d: impl Into<String>, p: &str) -> Move {
    Move { name: n.into(), dose: d.into(), part: Some(p.into()) }
}

fn is_warmup(n: &str) -> bool {
    let n = n.to_lowercase();
    n.contains("warm-up") || n == "cycling, easy" || n == "cat-cow"
}

fn is_cooldown(n: &str) -> bool {
    let n = n.to_lowercase();
    n.contains("stretch") || n.contains("cool-down") || n == "foam roll" || n == "child's pose"
}

/// Every workout gets a warm-up, the main part and a cool-down, tagged so the screens can
/// show them as three sections. Missing ends are added (and counted in the minutes).
pub fn three_part(mut s: Session) -> Session {
    let on_foot = s.moves.iter().any(|m| {
        let n = m.name.to_lowercase();
        n.contains("run") || n.contains("walk")
    });
    if !s.moves.first().map(|m| is_warmup(&m.name)).unwrap_or(false) {
        s.moves.insert(0, mv(if on_foot { "Warm-up walk" } else { "Dynamic warm-up" }, "5 min"));
        s.minutes += 5;
    }
    if s.moves.len() < 2 || !s.moves.last().map(|m| is_cooldown(&m.name)).unwrap_or(false) {
        s.moves.push(mv("Cool-down stretch", "5 min"));
        s.minutes += 5;
    }
    let n = s.moves.len();
    let first_cool = (1..n).rev().take_while(|&i| is_cooldown(&s.moves[i].name)).last().unwrap_or(n - 1);
    for (i, m) in s.moves.iter_mut().enumerate() {
        m.part = Some(if i == 0 { "warmup" } else if i >= first_cool { "cooldown" } else { "main" }.into());
    }
    s
}

fn s(title: &str, minutes: u32, moves: Vec<Move>) -> Option<Session> {
    Some(Session { title: title.into(), minutes, moves })
}

/// The 7 days (Monday first) of `week` (1-based) of a template; `None` is a rest day.
pub fn week(id: &str, week: u32) -> Option<Vec<Option<Session>>> {
    let w = week.max(1);
    let days = match id {
        "c25k" => {
            let run = (w).min(8); // minutes of running per block
            let reps = (8u32.saturating_sub(w / 2)).max(3);
            let session = |t: &str| {
                if w >= 7 {
                    s(t, 35, vec![mv("Warm-up walk", "5 min"), mv("Easy run", format!("{} min", 20 + (w - 7) * 5)), mv("Calf stretch", "2 × 30 s")])
                } else {
                    // each block: run `run` minutes, then walk 90 s (the timer counts the whole block)
                    let block = format!("{}", run as f32 + 1.5);
                    s(t, 30, vec![mv("Warm-up walk", "5 min"), mv(&format!("Run {run} min, walk 90 s"), format!("{reps} × {block} min")), mv("Cool-down stretch", "5 min")])
                }
            };
            vec![session("Run-walk"), None, session("Run-walk"), None, None, session("Run-walk"), None]
        }
        "10k" => {
            let long_km = 5 + w.min(6);
            vec![
                s("Easy run", 30, vec![mv("Warm-up walk", "5 min"), mv("Easy run", format!("{} km", 3 + w / 3)), mv("Calf stretch", "2 × 30 s")]),
                None,
                s("Lower body", 35, vec![mv("Glute bridges", "3 × 12"), mv("Wall sit", "3 × 30 s"), mv("Walking lunges", "3 × 10"), mv("Side-lying leg raises", "3 × 15"), mv("Cool-down stretch", "7 min")]),
                s("Intervals", 40, vec![mv("Warm-up walk", "8 min"), mv("Run 400 m, walk 200 m", format!("{} ×", 4 + w.min(6) / 2)), mv("Cool-down stretch", "6 min")]),
                None,
                s("Long run", 45 + w * 2, vec![mv("Long easy run", format!("{long_km} km")), mv("Foam roll", "10 min")]),
                s("Core & mobility", 25, vec![mv("Dead bug", "3 × 10"), mv("Bird dog", "3 × 10"), mv("Hip flexor stretch", "2 × 45 s")]),
            ]
        }
        "strength" => {
            let sets = if w >= 4 { 4 } else { 3 };
            let a = s("Full body A", 40, vec![mv("Goblet squat", format!("{sets} × 10")), mv("Push-ups", format!("{sets} × 8")), mv("Dumbbell row", format!("{sets} × 10")), mv("Plank", "3 × 30 s")]);
            let b = s("Full body B", 40, vec![mv("Romanian deadlift, light", format!("{sets} × 10")), mv("Overhead press", format!("{sets} × 8")), mv("Walking lunges", "3 × 10"), mv("Side plank", "3 × 20 s")]);
            vec![a.clone(), None, b, None, a, None, None]
        }
        "knees" => {
            let x = s("Strong knees", 30, vec![mv("Cycling, easy", "10 min"), mv("Glute bridges", "3 × 12"), mv("Wall sit, half depth", format!("3 × {} s", 20 + w * 5)), mv("Side-lying leg raises", "3 × 15"), mv("Step-ups, low step", "3 × 8")]);
            vec![x.clone(), None, x.clone(), None, x, s("Easy walk", 30, vec![mv("Gentle walk", "30 min")]), None]
        }
        "back" => {
            let flow = s("Back care", 15, vec![mv("Cat-cow", "1 min"), mv("Bird dog", "2 × 8"), mv("Dead bug", "2 × 8"), mv("Glute bridges", "2 × 10"), mv("Child's pose", "1 min")]);
            vec![flow.clone(), flow.clone(), flow.clone(), flow.clone(), flow, s("Walk", 25, vec![mv("Gentle walk", "25 min")]), None]
        }
        _ => return None,
    };
    Some(days.into_iter().map(|d| d.map(three_part)).collect())
}

pub fn template(id: &str) -> Option<&'static Template> {
    TEMPLATES.iter().find(|t| t.id == id)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_template_has_its_days() {
        for t in TEMPLATES {
            for w in 1..=t.weeks {
                let days = week(t.id, w).unwrap();
                assert_eq!(days.len(), 7);
                let workouts = days.iter().filter(|d| d.is_some()).count() as u32;
                assert!(workouts >= t.days_per_week, "{} week {w}: {workouts}", t.id);
                for d in days.into_iter().flatten() {
                    assert!(!d.moves.is_empty());
                    assert!(d.minutes > 0);
                }
            }
        }
        assert!(week("nope", 1).is_none());
    }

    #[test]
    fn every_workout_has_three_parts() {
        for t in TEMPLATES {
            for d in week(t.id, 1).unwrap().into_iter().flatten() {
                assert_eq!(d.moves[0].part.as_deref(), Some("warmup"), "{} {}", t.id, d.title);
                assert_eq!(d.moves.last().unwrap().part.as_deref(), Some("cooldown"), "{} {}", t.id, d.title);
                assert!(d.moves.iter().any(|m| m.part.as_deref() == Some("main")), "{} {}", t.id, d.title);
            }
        }
    }

    #[test]
    fn running_plans_progress() {
        let early = week("10k", 1).unwrap()[5].clone().unwrap();
        let late = week("10k", 6).unwrap()[5].clone().unwrap();
        assert_eq!(early.moves[1].dose, "6 km");
        assert_eq!(late.moves[1].dose, "11 km");
        let c25k_last = week("c25k", 8).unwrap()[0].clone().unwrap();
        assert_eq!(c25k_last.moves[1].dose, "25 min");
    }
}
