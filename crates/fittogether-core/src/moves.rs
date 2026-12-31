//! Exercises, what makes some of them a poor fit for certain conditions, the safer swap
//! FitTogether puts in their place, and the general safety tips for each condition.
//! A shared crew plan stays the same for everyone; each person's own copy is adapted.

use crate::profile::{Condition, HealthProfile};
use serde::{Deserialize, Serialize};

/// What an exercise asks of the body.
#[derive(Clone, Copy, Default)]
struct Load {
    jumping: bool,
    deep_knee: bool,
    downhill: bool,
    loaded_spine_flexion: bool,
    heavy_lift: bool,
    lying_on_back: bool,
    lying_on_front: bool,
    twisting: bool,
    hot_room: bool,
}

struct Exercise {
    name: &'static str,
    load: Load,
    how: &'static [&'static str],
}

const NONE: Load = Load { jumping: false, deep_knee: false, downhill: false, loaded_spine_flexion: false, heavy_lift: false, lying_on_back: false, lying_on_front: false, twisting: false, hot_room: false };

macro_rules! ex {
    ($name:expr, { $($f:ident),* }, $how:expr) => {
        Exercise { name: $name, load: Load { $($f: true,)* ..NONE }, how: $how }
    };
}

#[rustfmt::skip]
static EXERCISES: &[Exercise] = &[
    ex!("Warm-up walk", {}, &["Easy pace, swing your arms", "Finish a little warm, not out of breath"]),
    ex!("Gentle walk", {}, &["Relaxed pace you could chat at"]),
    ex!("Easy run", {}, &["Talking pace", "Short, light steps"]),
    ex!("Long easy run", {}, &["Slower than you think", "Walk breaks are fine"]),
    ex!("Run 400 m, walk 200 m", {}, &["Run strong but controlled", "Walk to recover fully"]),
    ex!("Run 1 min, walk 90 s", {}, &["Easy jog, then brisk walk", "Repeat until the timer ends"]),
    ex!("Downhill repeats", { downhill }, &["Short steps, lean slightly forward"]),
    ex!("Flat route or treadmill run", {}, &["Same effort on level ground"]),
    ex!("Cycling, easy", {}, &["Light gear, steady pedalling"]),
    ex!("Jump squats", { jumping, deep_knee }, &["Land softly"]),
    ex!("Burpees", { jumping }, &["Step back if you need to"]),
    ex!("Box jumps", { jumping }, &["Step down, don't jump down"]),
    ex!("Jumping jacks", { jumping }, &["Stay light on your feet"]),
    ex!("Step jacks", {}, &["Step one foot out at a time, arms up"]),
    ex!("Deep lunges", { deep_knee }, &["Knee over ankle"]),
    ex!("Walking lunges", { deep_knee }, &["Upright chest"]),
    ex!("Back squat, heavy", { deep_knee, heavy_lift }, &["Brace and breathe"]),
    ex!("Goblet squat", {}, &["Hold a weight at your chest", "Sit back to a comfortable depth"]),
    ex!("Box squat to a chair", {}, &["Sit to the chair, stand up tall", "Knees follow your toes"]),
    ex!("Wall sit", {}, &["Back flat on the wall, feet hip-width apart", "Only bend as far as feels comfortable", "Keep breathing, don't hold your breath"]),
    ex!("Wall sit, half depth", {}, &["Back flat on the wall", "Knees bent only a little", "Keep breathing"]),
    ex!("Glute bridges", {}, &["Feet flat, push through your heels", "Squeeze at the top, lower slowly"]),
    ex!("Side-lying leg raises", {}, &["Lie on your side, top leg straight", "Lift slowly, lower with control"]),
    ex!("Step-ups, low step", {}, &["Whole foot on the step", "Drive through the heel"]),
    ex!("Deadlift, heavy", { heavy_lift }, &["Flat back"]),
    ex!("Romanian deadlift, light", {}, &["Soft knees, hinge at the hips", "Light weight, slow and smooth"]),
    ex!("Sit-ups", { loaded_spine_flexion, lying_on_back }, &["Slow"]),
    ex!("Crunches", { loaded_spine_flexion, lying_on_back }, &["Slow"]),
    ex!("Russian twists", { loaded_spine_flexion, twisting }, &["Slow"]),
    ex!("Dead bug", { lying_on_back }, &["Lower back gently on the floor", "Reach opposite arm and leg, slowly"]),
    ex!("Bird dog", {}, &["On hands and knees, back flat", "Reach opposite arm and leg, hold 2 seconds"]),
    ex!("Plank", {}, &["Straight line from head to heels", "Breathe steadily"]),
    ex!("Side plank", {}, &["Elbow under shoulder", "Knees down is fine"]),
    ex!("Push-ups", {}, &["Hands under shoulders", "Lower your chest with control"]),
    ex!("Incline push-ups", {}, &["Hands on a bench or wall", "Body in one straight line"]),
    ex!("Bench press, heavy", { heavy_lift, lying_on_back }, &["Feet planted"]),
    ex!("Dumbbell row", {}, &["One hand on a bench", "Pull the elbow back to your hip"]),
    ex!("Overhead press", {}, &["Ribs down, press straight up"]),
    ex!("Superman hold", { lying_on_front }, &["Lift arms and legs a little"]),
    ex!("Toe touches", { loaded_spine_flexion }, &["Bend from the hips"]),
    ex!("Supine leg raises", { lying_on_back }, &["Lower back pressed down"]),
    ex!("Cat-cow", {}, &["Move slowly with your breath"]),
    ex!("Child's pose", {}, &["Knees wide, breathe into your back"]),
    ex!("Hip flexor stretch", {}, &["Half-kneel, tuck the tailbone", "Hold, don't bounce"]),
    ex!("Calf stretch", {}, &["Heel down, lean into the wall"]),
    ex!("Cool-down stretch", {}, &["Hold each stretch 20–30 seconds", "Breathe slowly"]),
    ex!("Mobility flow", {}, &["Slow, easy circles for each joint"]),
    ex!("Yoga flow", {}, &["Move with your breath"]),
    ex!("Gentle yoga flow", {}, &["Room temperature, easy poses", "Skip anything that strains"]),
    ex!("Hot yoga", { hot_room }, &["Hydrate"]),
    ex!("Foam roll", {}, &["Slow passes, avoid the joints"]),
    ex!("Swimming, easy", {}, &["Relaxed strokes, steady breathing"]),
    ex!("Mountain climbers", { jumping }, &["Hands under shoulders"]),
    ex!("Mountain climbers, slow", {}, &["Step one knee in at a time"]),
    // Warm-ups and cardio.
    ex!("Dynamic warm-up", {}, &["March on the spot and swing your arms", "Arm circles, leg swings and gentle hip circles", "Finish warm, not tired"]),
    ex!("Brisk walk", {}, &["Fast enough to breathe harder, slow enough to talk", "Swing your arms"]),
    ex!("Low-impact cardio circuit", {}, &["March, step jacks, punches and side steps, about a minute each", "Keep moving between moves"]),
    ex!("Cardio intervals", { jumping }, &["1 minute fast (jumping jacks, high knees or a jog), 1 minute easy", "Push in the fast part, recover in the easy part"]),
    ex!("Low-impact intervals", {}, &["1 minute brisk (fast march or quick step-ups), 1 minute easy", "No jumping needed"]),
    ex!("High knees", { jumping }, &["Drive your knees up, land softly"]),
    ex!("Marching high knees", {}, &["March, lifting each knee to hip height"]),
    ex!("Stair climbing", { deep_knee }, &["Steady pace, use the rail"]),
    ex!("Rowing machine, easy", {}, &["Push with your legs, then pull with your arms"]),
    // Strength by body area.
    ex!("Squat to press", {}, &["Squat to a comfortable depth holding light weights", "Stand up and press them overhead"]),
    ex!("Bicep curls", {}, &["Elbows tucked at your sides", "Lower slowly"]),
    ex!("Triceps dips on a chair", {}, &["Hands on a sturdy chair behind you", "Bend your elbows to about 90 degrees"]),
    ex!("Overhead triceps extension", {}, &["Hold one weight with both hands overhead", "Bend only at the elbows"]),
    ex!("Resistance band pull-aparts", {}, &["Arms straight in front, pull the band apart", "Squeeze your shoulder blades"]),
    ex!("Reverse fly, light", {}, &["Hinge forward with a flat back", "Lift light weights out to the sides"]),
    ex!("Dumbbell floor press", { lying_on_back }, &["Lie on the floor, press the weights up", "Lower until your elbows touch the floor"]),
    ex!("Lateral raises", {}, &["Light weights, raise to shoulder height", "Lead with your elbows"]),
    ex!("Front raises", {}, &["Raise light weights in front to shoulder height", "Don't swing"]),
    ex!("Bicycle crunches", { loaded_spine_flexion, twisting, lying_on_back }, &["Slow and controlled"]),
    ex!("Clamshells", {}, &["Lie on your side, knees bent", "Open your top knee, keep your feet together"]),
    ex!("Lateral band walks", {}, &["Band above your knees, slight squat", "Step sideways, keep tension in the band"]),
    ex!("Fire hydrants", {}, &["On hands and knees", "Lift one bent knee out to the side"]),
    ex!("Donkey kicks", {}, &["On hands and knees", "Press one heel up towards the ceiling"]),
    ex!("Hip thrusts", {}, &["Shoulders on a bench or sofa", "Drive your hips up, squeeze at the top"]),
    ex!("Sumo squat", {}, &["Wide stance, toes turned out", "Sit down to a comfortable depth"]),
    ex!("Side-lying inner thigh lifts", {}, &["Lie on your side, top foot planted in front", "Lift the bottom leg slowly"]),
    ex!("Seated pillow squeeze", {}, &["Sit tall with a pillow between your knees", "Squeeze for 5 seconds, release"]),
    ex!("Calf raises", {}, &["Rise onto your toes, lower slowly", "Hold a wall for balance"]),
    ex!("Single-leg calf raises", {}, &["One foot at a time, hold a wall"]),
    // Cool-down stretches.
    ex!("Hamstring stretch", {}, &["Heel forward, hinge at the hips", "Hold 30 seconds each side"]),
    ex!("Quad stretch", {}, &["Hold your ankle behind you, knees together", "Hold a wall for balance"]),
    ex!("Chest opener stretch", {}, &["Hands clasped behind you, lift gently", "Breathe into your chest"]),
    ex!("Shoulder stretch", {}, &["Bring one arm across your chest", "Hold 20 to 30 seconds each side"]),
    ex!("Triceps stretch", {}, &["Reach one hand down your back", "Gently press the elbow with the other hand"]),
    ex!("Figure-4 hip stretch", {}, &["Ankle over the opposite knee", "Sit back gently until you feel the stretch"]),
    ex!("Inner thigh stretch", {}, &["Sit with the soles of your feet together", "Let your knees drop gently"]),
];

fn find(name: &str) -> Option<&'static Exercise> {
    let mut n = name.to_lowercase();
    // Couch to 5K's blocks grow each week ("Run 3 min, walk 90 s"); they share one entry.
    if n.starts_with("run ") && n.ends_with(" min, walk 90 s") {
        n = "run 1 min, walk 90 s".into();
    }
    EXERCISES.iter().find(|e| e.name.to_lowercase() == n)
}

/// Whether a move is a poor fit for a condition.
fn unsuitable(e: &Exercise, c: Condition) -> bool {
    let l = e.load;
    match c {
        Condition::KneePain => l.jumping || l.deep_knee || l.downhill,
        Condition::LowerBackPain => l.loaded_spine_flexion || l.heavy_lift || l.twisting,
        Condition::HighBloodPressure => l.heavy_lift,
        Condition::Pregnancy => l.jumping || l.lying_on_back || l.lying_on_front || l.heavy_lift || l.hot_room || l.twisting,
        _ => false,
    }
}

/// Safer stand-ins, best first; the first that suits every condition is used.
fn alternatives(name: &str) -> &'static [&'static str] {
    match name {
        "Jump squats" => &["Glute bridges", "Box squat to a chair", "Goblet squat"],
        "Burpees" => &["Incline push-ups", "Mountain climbers, slow", "Step jacks"],
        "Box jumps" => &["Step-ups, low step", "Glute bridges"],
        "Jumping jacks" => &["Step jacks"],
        "Mountain climbers" => &["Mountain climbers, slow", "Bird dog"],
        "Deep lunges" => &["Wall sit, half depth", "Glute bridges"],
        "Walking lunges" => &["Side-lying leg raises", "Step-ups, low step", "Glute bridges"],
        "Back squat, heavy" => &["Goblet squat", "Box squat to a chair", "Wall sit, half depth"],
        "Downhill repeats" => &["Flat route or treadmill run", "Cycling, easy"],
        "Deadlift, heavy" => &["Romanian deadlift, light", "Glute bridges", "Bird dog"],
        "Bench press, heavy" => &["Push-ups", "Incline push-ups"],
        "Sit-ups" | "Crunches" => &["Dead bug", "Bird dog", "Plank"],
        "Russian twists" => &["Side plank", "Bird dog"],
        "Toe touches" => &["Cat-cow", "Hip flexor stretch"],
        "Supine leg raises" => &["Dead bug", "Bird dog"],
        "Dead bug" => &["Bird dog", "Plank"],
        "Superman hold" => &["Bird dog"],
        "Hot yoga" => &["Gentle yoga flow"],
        "Glute bridges" => &["Box squat to a chair", "Side-lying leg raises"],
        "Cardio intervals" => &["Low-impact intervals", "Cycling, easy"],
        "High knees" => &["Marching high knees"],
        "Stair climbing" => &["Cycling, easy", "Brisk walk"],
        "Dumbbell floor press" => &["Incline push-ups", "Push-ups"],
        "Bicycle crunches" => &["Dead bug", "Bird dog", "Side plank"],
        _ => &["Gentle walk"],
    }
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Move {
    pub name: String,
    pub dose: String,
    /// "warmup", "main" or "cooldown".
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub part: Option<String>,
}

#[derive(Clone, Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct AdaptedMove {
    pub name: String,
    pub dose: String,
    pub part: Option<String>,
    /// The move from the plan that this replaces, if it was swapped.
    pub swapped_from: Option<String>,
    /// "knee pain", "back pain and pregnancy"…
    pub because: Option<String>,
    pub how: Vec<&'static str>,
}

fn join_reasons(cs: &[Condition]) -> String {
    let words: Vec<&str> = cs.iter().map(|c| c.short()).collect();
    match words.len() {
        0 => String::new(),
        1 => words[0].to_string(),
        _ => format!("{} and {}", words[..words.len() - 1].join(", "), words[words.len() - 1]),
    }
}

/// A person's own version of a plan day: unsuitable moves swapped, with the reason.
pub fn adapt(moves: &[Move], p: &HealthProfile) -> Vec<AdaptedMove> {
    let conds = p.sorted_conditions();
    moves
        .iter()
        .map(|m| {
            let Some(e) = find(&m.name) else {
                return AdaptedMove { name: m.name.clone(), dose: m.dose.clone(), part: m.part.clone(), swapped_from: None, because: None, how: vec![] };
            };
            let bad: Vec<Condition> = conds.iter().copied().filter(|&c| unsuitable(e, c)).collect();
            if bad.is_empty() {
                return AdaptedMove { name: m.name.clone(), dose: m.dose.clone(), part: m.part.clone(), swapped_from: None, because: None, how: e.how.to_vec() };
            }
            let swap = alternatives(e.name)
                .iter()
                .filter_map(|n| find(n))
                .find(|alt| !conds.iter().any(|&c| unsuitable(alt, c)))
                .unwrap_or_else(|| find("Gentle walk").expect("gentle walk is in the library"));
            AdaptedMove {
                name: swap.name.into(),
                dose: m.dose.clone(),
                part: m.part.clone(),
                swapped_from: Some(m.name.clone()),
                because: Some(join_reasons(&bad)),
                how: swap.how.to_vec(),
            }
        })
        .collect()
}

#[derive(Clone, Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Swap {
    pub from: &'static str,
    pub to: &'static str,
}

/// The common swaps for one condition, for the "For you" screen.
pub fn swaps_for(c: Condition, p: &HealthProfile) -> Vec<Swap> {
    let conds = p.sorted_conditions();
    EXERCISES
        .iter()
        .filter(|e| unsuitable(e, c))
        .filter_map(|e| {
            let to = alternatives(e.name).iter().filter_map(|n| find(n)).find(|a| !conds.iter().any(|&k| unsuitable(a, k)))?;
            Some(Swap { from: e.name, to: to.name })
        })
        .take(4)
        .collect()
}

/// General safety tips per condition (public health advice, not medical advice).
pub fn tips(c: Condition) -> &'static [&'static str] {
    match c {
        Condition::HighBloodPressure => &[
            "Breathe out on every effort. Never hold your breath when lifting.",
            "Warm up and cool down for 5 to 10 minutes.",
            "Aim for 150 minutes of moderate activity a week.",
        ],
        Condition::Type2Diabetes => &[
            "If you take insulin or medicine that can cause lows, keep a fast sugar snack with you.",
            "A 10-minute walk after meals helps steady blood sugar.",
            "Check your feet after workouts and wear well-fitting shoes.",
        ],
        Condition::KneePain => &[
            "Choose flat routes and soft surfaces when you run or walk.",
            "Bend only as far as feels comfortable. Some ache is fine, sharp pain is not.",
            "Strong hips and thighs take load off the knee: keep the bridges and leg raises.",
        ],
        Condition::LowerBackPain => &[
            "Keep moving: gentle activity usually helps back pain more than rest.",
            "Brace your stomach lightly and keep your back long when you lift.",
            "Swap sudden twists and heavy lifts for slow, controlled moves.",
        ],
        Condition::Asthma => &[
            "Warm up for at least 10 minutes.",
            "If you have a reliever inhaler, keep it with you during workouts.",
            "Cold, dry air can trigger symptoms: cover your mouth or train indoors.",
        ],
        Condition::HighCholesterol => &[
            "Regular brisk walking, cycling or swimming helps your cholesterol balance.",
            "Aim for 150 minutes of moderate activity a week.",
        ],
        Condition::Pcos => &[
            "Mix strength work with cardio: both help how your body uses insulin.",
            "Consistency matters more than intensity.",
        ],
        Condition::Thyroid => &[
            "Energy can vary day to day: take an easier day when you need one.",
            "If you take thyroid medicine, ask your doctor how to time it around meals.",
        ],
        Condition::Pregnancy => &[
            "Check with your doctor or midwife before starting or changing exercise.",
            "After the first trimester, avoid lying flat on your back.",
            "Skip jumping, contact sports and anything with a risk of falling.",
            "You should be able to talk while you exercise.",
        ],
    }
}

/// The warning shown on every advice screen.
pub const STOP_SIGNS: &str = "Stop and get help if you feel chest pain, dizziness, faintness or are very short of breath.";

/// Whether a move is in the library (for tests of generated plans).
pub fn known(name: &str) -> bool {
    find(name).is_some()
}

/// How-to tips for one move by name (empty if unknown).
pub fn how_to(name: &str) -> Vec<&'static str> {
    find(name).map(|e| e.how.to_vec()).unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::profile::HealthProfile;

    fn m(n: &str, d: &str) -> Move {
        Move { name: n.into(), dose: d.into(), part: None }
    }

    #[test]
    fn knee_pain_swaps_jumps_and_deep_bends() {
        let p = HealthProfile { conditions: vec![Condition::KneePain], ..Default::default() };
        let out = adapt(&[m("Jump squats", "3 × 10"), m("Glute bridges", "3 × 12"), m("Deep lunges", "3 × 8")], &p);
        assert_eq!(out[0].name, "Glute bridges");
        assert_eq!(out[0].swapped_from.as_deref(), Some("Jump squats"));
        assert_eq!(out[0].because.as_deref(), Some("knee pain"));
        assert_eq!(out[0].dose, "3 × 10");
        assert_eq!(out[1].swapped_from, None);
        assert_eq!(out[2].name, "Wall sit, half depth");
    }

    #[test]
    fn several_conditions_pick_a_swap_that_suits_all() {
        // Dead bug suits back pain but not pregnancy (lying on the back): bird dog suits both.
        let p = HealthProfile { conditions: vec![Condition::LowerBackPain, Condition::Pregnancy], ..Default::default() };
        let out = adapt(&[m("Crunches", "2 × 12")], &p);
        assert_eq!(out[0].name, "Bird dog");
        assert_eq!(out[0].because.as_deref(), Some("back pain and pregnancy"));
        let out = adapt(&[m("Glute bridges", "3 × 12")], &p);
        assert_eq!(out[0].swapped_from, None, "bridges are fine for both");
    }

    #[test]
    fn heavy_lifts_and_blood_pressure() {
        let p = HealthProfile { conditions: vec![Condition::HighBloodPressure], ..Default::default() };
        let out = adapt(&[m("Deadlift, heavy", "5 × 3"), m("bench press, heavy", "5 × 5")], &p);
        assert_eq!(out[0].name, "Romanian deadlift, light");
        assert_eq!(out[1].name, "Push-ups");
    }

    #[test]
    fn unknown_moves_pass_through() {
        let out = adapt(&[m("Salsa class", "45 min")], &HealthProfile::default());
        assert_eq!(out[0].name, "Salsa class");
        assert!(out[0].how.is_empty());
    }

    #[test]
    fn every_alternative_exists_and_every_condition_has_tips() {
        for e in EXERCISES {
            for a in alternatives(e.name) {
                assert!(find(a).is_some(), "{a} (for {}) is missing", e.name);
            }
        }
        for c in Condition::ALL {
            assert!(!tips(c).is_empty());
        }
        let p = HealthProfile { conditions: vec![Condition::KneePain], ..Default::default() };
        let s = swaps_for(Condition::KneePain, &p);
        assert!(s.len() >= 3);
        assert!(s.iter().all(|w| w.from != w.to));
    }
}
