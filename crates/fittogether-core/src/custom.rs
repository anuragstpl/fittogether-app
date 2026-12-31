//! A personal plan built from onboarding: goals, workouts a week (1 to 7), minutes per
//! workout and body areas to focus on. Every workout has a warm-up, a main part and a
//! cool-down; cardio comes in when it helps the goals; six- and seven-day weeks get lighter
//! days and active recovery instead of back-to-back hard sessions. Health conditions are
//! handled afterwards by `moves::adapt`, which swaps unsuitable moves per person.

use crate::moves::Move;
use crate::templates::{part, Session};
use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, Serialize, Deserialize, Default, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct PlanSpec {
    pub goals: Vec<String>,
    pub days: u32,
    pub minutes: u32,
    pub areas: Vec<String>,
    /// "beginner" (the default) or "regular".
    pub level: String,
}

pub const WEEKS: u32 = 8;

#[derive(Clone, Copy, PartialEq, Debug)]
enum Focus {
    Full,
    Upper,
    Lower,
}

#[derive(Clone, Copy, PartialEq, Debug)]
enum Kind {
    Strength(Focus),
    /// Strength with a cardio finisher.
    Circuit,
    Cardio,
    Intervals,
    Run,
    /// Core and mobility: a lighter day.
    Light,
    Recovery,
}

impl PlanSpec {
    fn wants(&self, g: &str) -> bool {
        self.goals.iter().any(|x| x == g)
    }
    fn strength_focus(&self) -> bool {
        ["strong", "build_muscle", "toned", "firmness"].iter().any(|g| self.wants(g))
    }
    fn cardio_focus(&self) -> bool {
        ["lose", "burn_fat", "move", "energy", "blood_sugar"].iter().any(|g| self.wants(g))
    }
    fn gentle(&self) -> bool {
        self.wants("ease")
    }
    fn areas(&self) -> Vec<&str> {
        let v: Vec<&str> = self.areas.iter().map(|s| s.as_str()).filter(|a| *a != "full" && *a != "all").collect();
        v
    }
}

/// The plan's name, from the goals.
pub fn name(spec: &PlanSpec) -> &'static str {
    if spec.wants("run") {
        "Run & strength"
    } else if spec.gentle() {
        "Gentle strength"
    } else if spec.wants("lose") || spec.wants("burn_fat") {
        "Fat burn & strength"
    } else if spec.wants("build_muscle") || spec.wants("strong") {
        "Strength builder"
    } else if spec.wants("toned") || spec.wants("firmness") {
        "Tone & strengthen"
    } else if spec.wants("blood_sugar") {
        "Strength & steady cardio"
    } else {
        "Feel-good fitness"
    }
}

/// Which weekdays (0 = Monday) have workouts.
fn days_for(n: u32) -> Vec<usize> {
    match n {
        0 | 1 => vec![2],
        2 => vec![1, 4],
        3 => vec![0, 2, 4],
        4 => vec![0, 1, 3, 5],
        5 => vec![0, 1, 2, 4, 5],
        6 => vec![0, 1, 2, 3, 4, 5],
        _ => (0..7).collect(),
    }
}

/// The kind of each workout of the week, in order.
fn kinds(spec: &PlanSpec) -> Vec<Kind> {
    let n = spec.days.clamp(1, 7);
    if n == 1 {
        return vec![if spec.wants("run") { Kind::Run } else { Kind::Circuit }];
    }
    let run = spec.wants("run");
    let n_run = if run { n.div_ceil(2).min(3) } else { 0 };
    let n_rec = u32::from(n == 7);
    let n_light = u32::from(n >= 6);
    let rest = n - n_run - n_rec - n_light;
    let n_str = if spec.strength_focus() && !spec.cardio_focus() {
        ((rest as f32) * 0.65).ceil() as u32
    } else if spec.cardio_focus() && !spec.strength_focus() {
        ((rest as f32) * 0.5).floor().max(1.0) as u32
    } else {
        rest.div_ceil(2)
    }
    .min(rest);
    let n_cardio = rest - n_str;

    // Strength sessions: split upper and lower when there are three or more.
    let areas = spec.areas();
    let upper_only = !areas.is_empty() && areas.iter().all(|a| is_upper(a));
    let lower_only = !areas.is_empty() && areas.iter().all(|a| is_lower(a));
    let cycle: [Focus; 4] = if upper_only {
        [Focus::Upper, Focus::Lower, Focus::Upper, Focus::Full]
    } else if lower_only {
        [Focus::Lower, Focus::Upper, Focus::Lower, Focus::Full]
    } else {
        [Focus::Lower, Focus::Upper, Focus::Full, Focus::Lower]
    };
    let mut strength: Vec<Kind> = (0..n_str).map(|i| Kind::Strength(if n_str >= 3 { cycle[i as usize % 4] } else { Focus::Full })).collect();
    // With fat loss in mind, the strength days end with a short cardio finisher.
    if (spec.wants("lose") || spec.wants("burn_fat")) && !spec.gentle() && spec.minutes >= 30 {
        for k in strength.iter_mut().filter(|k| **k == Kind::Strength(Focus::Full)) {
            *k = Kind::Circuit;
        }
    }
    let cardio: Vec<Kind> = (0..n_cardio)
        .map(|i| if (spec.wants("lose") || spec.wants("burn_fat") || spec.wants("energy")) && !spec.gentle() && i % 2 == 1 { Kind::Intervals } else { Kind::Cardio })
        .collect();
    let others: Vec<Kind> = std::iter::repeat_n(Kind::Run, n_run as usize).chain(cardio).collect();

    // Alternate strength with the rest so hard strength days aren't back to back.
    let mut seq = Vec::new();
    let (mut s, mut o) = (strength.into_iter(), others.into_iter());
    loop {
        match (s.next(), o.next()) {
            (None, None) => break,
            (a, b) => {
                seq.extend(a);
                seq.extend(b);
            }
        }
    }
    if n_light == 1 {
        seq.insert(3.min(seq.len()), Kind::Light);
    }
    if n_rec == 1 {
        seq.push(Kind::Recovery);
    }
    seq
}

fn is_upper(a: &str) -> bool {
    matches!(a, "arms" | "upper_back" | "chest" | "shoulders" | "upper")
}
fn is_lower(a: &str) -> bool {
    matches!(a, "legs" | "glutes" | "hips" | "inner_thighs" | "calves" | "lower")
}

fn pool(area: &str) -> &'static [&'static str] {
    match area {
        "arms" => &["Bicep curls", "Triceps dips on a chair", "Overhead triceps extension"],
        "upper_back" => &["Dumbbell row", "Resistance band pull-aparts", "Reverse fly, light"],
        "lower_back" => &["Bird dog", "Superman hold", "Glute bridges"],
        "chest" => &["Push-ups", "Incline push-ups", "Dumbbell floor press"],
        "shoulders" => &["Overhead press", "Lateral raises", "Front raises"],
        "abs" => &["Plank", "Dead bug", "Side plank", "Bicycle crunches", "Mountain climbers, slow"],
        "hips" => &["Clamshells", "Lateral band walks", "Fire hydrants"],
        "legs" => &["Goblet squat", "Step-ups, low step", "Walking lunges", "Wall sit"],
        "glutes" => &["Glute bridges", "Hip thrusts", "Donkey kicks", "Romanian deadlift, light"],
        "inner_thighs" => &["Sumo squat", "Side-lying inner thigh lifts", "Seated pillow squeeze"],
        "calves" => &["Calf raises", "Single-leg calf raises"],
        _ => &[],
    }
}

fn expand(area: &str) -> Vec<&'static str> {
    match area {
        "upper" => vec!["chest", "upper_back", "shoulders", "arms"],
        "lower" => vec!["legs", "glutes", "hips", "inner_thighs", "calves"],
        "arms" => vec!["arms"],
        "upper_back" => vec!["upper_back"],
        "lower_back" => vec!["lower_back"],
        "chest" => vec!["chest"],
        "shoulders" => vec!["shoulders"],
        "abs" => vec!["abs"],
        "hips" => vec!["hips"],
        "legs" => vec!["legs"],
        "glutes" => vec!["glutes"],
        "inner_thighs" => vec!["inner_thighs"],
        "calves" => vec!["calves"],
        _ => vec![],
    }
}

fn stretch_for(area: &str) -> &'static str {
    match area {
        "legs" => "Hamstring stretch",
        "glutes" | "hips" => "Figure-4 hip stretch",
        "chest" | "shoulders" | "upper_back" => "Chest opener stretch",
        "arms" => "Triceps stretch",
        "calves" => "Calf stretch",
        "inner_thighs" => "Inner thigh stretch",
        "lower_back" => "Child's pose",
        "abs" => "Cat-cow",
        "upper" => "Shoulder stretch",
        "lower" => "Quad stretch",
        _ => "Hamstring stretch",
    }
}

const HOLDS: &[&str] = &["Plank", "Side plank", "Wall sit", "Superman hold", "Seated pillow squeeze"];

fn strength_dose(name: &str, week: u32, regular: bool) -> String {
    let sets = if regular || week >= 3 { 3 } else { 2 };
    if HOLDS.contains(&name) {
        format!("{sets} × {} s", 20 + 5 * week.min(6))
    } else {
        format!("{sets} × {}", if week >= 5 { 12 } else { 10 })
    }
}

/// `k` strength moves for a focus, leaning on the chosen areas but keeping the session balanced.
fn strength_moves(spec: &PlanSpec, focus: Focus, k: usize, rotate: usize) -> Vec<&'static str> {
    let base: [&[&'static str]; 2] = match focus {
        Focus::Full => [&["Goblet squat", "Push-ups", "Dumbbell row", "Glute bridges", "Plank", "Overhead press"], &["Romanian deadlift, light", "Incline push-ups", "Dumbbell row", "Step-ups, low step", "Dead bug", "Squat to press"]],
        Focus::Upper => [&["Push-ups", "Dumbbell row", "Overhead press", "Plank", "Bicep curls"], &["Incline push-ups", "Resistance band pull-aparts", "Lateral raises", "Side plank", "Triceps dips on a chair"]],
        Focus::Lower => [&["Goblet squat", "Glute bridges", "Romanian deadlift, light", "Dead bug", "Calf raises"], &["Step-ups, low step", "Hip thrusts", "Sumo squat", "Bird dog", "Clamshells"]],
    };
    let base = base[rotate % 2];
    let fits = |a: &str| match focus {
        Focus::Full => true,
        Focus::Upper => is_upper(a) || a == "abs",
        Focus::Lower => is_lower(a) || a == "abs" || a == "lower_back",
    };
    let picked: Vec<&'static str> = spec.areas().iter().filter(|a| fits(a)).flat_map(|a| expand(a)).collect();
    let mut out: Vec<&'static str> = Vec::new();
    let push = |out: &mut Vec<&'static str>, m: &'static str| {
        if !out.contains(&m) {
            out.push(m);
        }
    };
    // The main compound move first, then the focus areas (up to half the session, two moves
    // an area at most), then the balanced base.
    push(&mut out, base[0]);
    let room = 1 + (k / 2).max(1);
    for round in 0..2 {
        for a in &picked {
            let p = pool(a);
            if out.len() >= room.min(k) || p.is_empty() {
                continue;
            }
            push(&mut out, p[(round + rotate) % p.len()]);
        }
    }
    for m in base.iter().skip(1) {
        if out.len() >= k {
            break;
        }
        push(&mut out, m);
    }
    // A core move last when there's room and none yet.
    let core = ["Plank", "Dead bug", "Side plank", "Bird dog", "Bicycle crunches", "Mountain climbers, slow"];
    if k >= 4 && !out.iter().any(|m| core.contains(m)) {
        if out.len() >= k {
            out.pop();
        }
        out.push(if rotate % 2 == 0 { "Plank" } else { "Dead bug" });
    }
    out.truncate(k.max(1));
    out
}

fn cardio_main(spec: &PlanSpec) -> &'static str {
    if spec.gentle() {
        "Cycling, easy"
    } else {
        // Runners cross-train with walking on the days between runs.
        "Brisk walk"
    }
}

/// One workout of the plan.
fn session(spec: &PlanSpec, kind: Kind, week: u32, index: usize, nth_strength: usize) -> Session {
    let minutes = match spec.minutes {
        0 => 30,
        m => m.clamp(10, 90),
    };
    let minutes = if kind == Kind::Recovery { minutes.min(30) } else { minutes };
    let regular = spec.level == "regular";
    let (warm, cool) = if minutes <= 15 { (3, 2) } else { (5, 5) };
    let main = minutes - warm - cool;
    let on_foot = matches!(kind, Kind::Run | Kind::Cardio) && !spec.gentle();
    let mut moves: Vec<Move> = vec![part(if on_foot { "Warm-up walk" } else { "Dynamic warm-up" }, format!("{warm} min"), "warmup")];
    let title: String;
    let areas = spec.areas();
    let stretch_area = areas.get(index % areas.len().max(1)).copied().unwrap_or(match kind {
        Kind::Strength(Focus::Upper) => "upper",
        _ => "lower",
    });
    let strength_focus = match kind {
        Kind::Strength(f) => Some(f),
        Kind::Circuit => Some(Focus::Full),
        _ => None,
    };
    match kind {
        Kind::Strength(_) | Kind::Circuit => {
            let focus = strength_focus.unwrap_or(Focus::Full);
            let finisher = if kind == Kind::Circuit { (main / 3).max(5) } else { 0 };
            let k = (((main - finisher) as f32) / 5.0).round().clamp(2.0, 8.0) as usize;
            for m in strength_moves(spec, focus, k, nth_strength) {
                moves.push(part(m, strength_dose(m, week, regular), "main"));
            }
            if finisher > 0 {
                moves.push(part(if spec.gentle() { "Low-impact intervals" } else { "Low-impact cardio circuit" }, format!("{finisher} min"), "main"));
            }
            title = match (kind, focus) {
                (Kind::Circuit, _) => "Strength + cardio".into(),
                (_, Focus::Upper) => "Upper body strength".into(),
                (_, Focus::Lower) => "Lower body strength".into(),
                _ => "Full body strength".into(),
            };
        }
        Kind::Cardio => {
            moves.push(part(cardio_main(spec), format!("{main} min"), "main"));
            title = match cardio_main(spec) {
                "Cycling, easy" => "Easy cardio".into(),
                _ => "Cardio: brisk walk".into(),
            };
        }
        Kind::Intervals => {
            // Short blocks of effort that grow over the weeks; the rest of the time is a brisk walk.
            let cap = if regular { 10 } else { 5 + week.min(8) / 2 };
            let rounds = (main / 2).clamp(3, cap);
            let name = if week <= 2 && !regular { "Low-impact intervals" } else { "Cardio intervals" };
            moves.push(part(name, format!("{rounds} × 2 min"), "main"));
            if main > rounds * 2 + 2 {
                moves.push(part("Brisk walk", format!("{} min", main - rounds * 2), "main"));
            }
            title = "Cardio intervals".into();
        }
        Kind::Run => {
            let w = if regular { week + 2 } else { week };
            if w >= 7 {
                moves.push(part("Easy run", format!("{} min", main.min(20 + (w - 7) * 5)), "main"));
            } else {
                let run = w.min(8);
                let block = run as f32 + 1.5;
                let reps = ((main as f32) / block).floor().clamp(2.0, 8.0) as u32;
                moves.push(part(&format!("Run {run} min, walk 90 s"), format!("{reps} × {block} min"), "main"));
            }
            title = "Run-walk".into();
        }
        Kind::Light => {
            let k = ((main as f32) / 4.0).round().clamp(2.0, 6.0) as usize;
            for m in ["Bird dog", "Dead bug", "Glute bridges", "Side plank", "Cat-cow", "Mobility flow"].iter().take(k) {
                let dose = if *m == "Mobility flow" || *m == "Cat-cow" { "3 min".to_string() } else { strength_dose(m, week.min(2), false) };
                moves.push(part(m, dose, "main"));
            }
            title = "Core & mobility".into();
        }
        Kind::Recovery => {
            let walk = (main * 2 / 3).max(5);
            moves[0] = part("Warm-up walk", format!("{warm} min"), "warmup");
            moves.push(part("Gentle walk", format!("{walk} min"), "main"));
            moves.push(part("Mobility flow", format!("{} min", (main - walk).max(3)), "main"));
            title = "Active recovery".into();
        }
    }
    let stretch = stretch_for(stretch_area);
    if minutes >= 30 && stretch != "Cat-cow" {
        moves.push(part("Cool-down stretch", format!("{} min", cool - 2), "cooldown"));
        moves.push(part(stretch, "2 × 30 s", "cooldown"));
    } else {
        moves.push(part("Cool-down stretch", format!("{cool} min"), "cooldown"));
    }
    // No repeated names in one workout (the day's checklist counts moves by name).
    let mut seen = std::collections::HashSet::new();
    moves.retain(|m| seen.insert(m.name.clone()));
    Session { title, minutes, moves }
}

/// The 7 days (Monday first) of `week` (1-based) of the personal plan; `None` is a rest day.
pub fn week(spec: &PlanSpec, week: u32) -> Vec<Option<Session>> {
    let w = week.clamp(1, WEEKS);
    let days = days_for(spec.days.clamp(1, 7));
    let ks = kinds(spec);
    let mut out: Vec<Option<Session>> = vec![None; 7];
    let mut nth = 0;
    for (i, (&d, &k)) in days.iter().zip(ks.iter()).enumerate() {
        out[d] = Some(session(spec, k, w, i, nth));
        if matches!(k, Kind::Strength(_) | Kind::Circuit) {
            nth += 1;
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::moves;

    fn spec(goals: &[&str], days: u32, minutes: u32, areas: &[&str]) -> PlanSpec {
        PlanSpec { goals: goals.iter().map(|s| s.to_string()).collect(), days, minutes, areas: areas.iter().map(|s| s.to_string()).collect(), level: String::new() }
    }

    #[test]
    fn any_frequency_from_one_to_seven() {
        for days in 1..=7 {
            for goals in [&["lose"][..], &["build_muscle"], &["run"], &["ease"], &["toned", "burn_fat"], &[]] {
                for minutes in [15, 30, 45, 60] {
                    let s = spec(goals, days, minutes, &[]);
                    for w in 1..=WEEKS {
                        let wk = week(&s, w);
                        assert_eq!(wk.len(), 7);
                        assert_eq!(wk.iter().flatten().count() as u32, days, "{goals:?} {days} days");
                        for d in wk.iter().flatten() {
                            assert_eq!(d.moves[0].part.as_deref(), Some("warmup"), "{}", d.title);
                            assert_eq!(d.moves.last().unwrap().part.as_deref(), Some("cooldown"), "{}", d.title);
                            assert!(d.moves.iter().any(|m| m.part.as_deref() == Some("main")), "{}", d.title);
                            for m in &d.moves {
                                assert!(moves::known(&m.name) || m.name.starts_with("Run "), "{} is not in the library", m.name);
                            }
                        }
                    }
                }
            }
        }
    }

    #[test]
    fn seven_days_include_recovery_and_a_light_day() {
        let wk = week(&spec(&["lose"], 7, 45, &[]), 3);
        let titles: Vec<_> = wk.iter().flatten().map(|s| s.title.as_str()).collect();
        assert!(titles.contains(&"Active recovery"), "{titles:?}");
        assert!(titles.contains(&"Core & mobility"), "{titles:?}");
        assert_eq!(titles.last(), Some(&"Active recovery"));
        // No two full strength days in a row.
        for pair in titles.windows(2) {
            assert!(!(pair[0].contains("strength") && pair[1].contains("strength") && pair[0] == pair[1]), "{titles:?}");
        }
    }

    #[test]
    fn weight_loss_gets_cardio_and_muscle_gets_strength() {
        let lose = week(&spec(&["lose"], 4, 45, &[]), 2);
        let titles: Vec<_> = lose.iter().flatten().map(|s| s.title.clone()).collect();
        assert!(titles.iter().any(|t| t.contains("Cardio") || t.contains("cardio")), "{titles:?}");
        let muscle = week(&spec(&["build_muscle"], 4, 45, &[]), 2);
        let n = muscle.iter().flatten().filter(|s| s.title.contains("strength")).count();
        assert!(n >= 3, "{:?}", muscle.iter().flatten().map(|s| &s.title).collect::<Vec<_>>());
    }

    #[test]
    fn focus_areas_add_moves_but_stay_balanced() {
        let s = spec(&["toned"], 2, 45, &["glutes", "arms"]);
        let d = week(&s, 1).into_iter().flatten().next().unwrap();
        let names: Vec<_> = d.moves.iter().map(|m| m.name.as_str()).collect();
        assert!(names.iter().any(|n| pool("glutes").contains(n)), "{names:?}");
        assert!(names.iter().any(|n| pool("arms").contains(n)), "{names:?}");
        assert!(names.contains(&"Goblet squat") || names.contains(&"Romanian deadlift, light"), "{names:?}");
        assert!(names.iter().any(|n| ["Plank", "Dead bug"].contains(n)), "{names:?}");
    }

    #[test]
    fn same_focus_never_on_back_to_back_days() {
        for areas in [&["chest", "arms"][..], &["glutes"], &[]] {
            for days in 3..=7 {
                let wk = week(&spec(&["build_muscle"], days, 45, areas), 4);
                for pair in wk.windows(2) {
                    if let (Some(a), Some(b)) = (&pair[0], &pair[1]) {
                        assert!(!(a.title == b.title && a.title.contains("strength")), "{areas:?} {days}: {} twice", a.title);
                    }
                }
            }
        }
        // Two full-body days in a week aren't identical.
        let wk = week(&spec(&["ease"], 3, 30, &[]), 1);
        let s: Vec<_> = wk.iter().flatten().filter(|d| d.title.contains("strength")).collect();
        assert_ne!(s[0].moves, s[1].moves);
    }

    #[test]
    fn progression_over_the_weeks() {
        let s = spec(&["build_muscle"], 3, 30, &[]);
        let early = week(&s, 1).into_iter().flatten().next().unwrap();
        let late = week(&s, 6).into_iter().flatten().next().unwrap();
        assert!(early.moves[1].dose.starts_with("2 ×"));
        assert!(late.moves[1].dose.starts_with("3 ×"));
        assert_eq!(name(&s), "Strength builder");
        assert_eq!(name(&spec(&["lose", "toned"], 3, 30, &[])), "Fat burn & strength");
    }
}
