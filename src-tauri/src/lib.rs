//! FitTogether: the app's commands. Crew data lives in Supabase (the screens talk to it
//! directly, guarded by the database's row rules); this side holds the parts that work
//! without a network: health-aware advice, plan templates and progress maths, all from
//! `fittogether-core` and unit-tested there.

use fittogether_core::{
    advice::{self, Advice},
    calories::{self, CaloriePlan},
    custom::{self, PlanSpec},
    meals::{self, MealPick},
    moves::{self, AdaptedMove, Move},
    progress::{self, DayLog, Rings, Totals},
    templates::{self, Session, Template},
    Date, HealthProfile,
};

#[tauri::command]
fn advice(profile: HealthProfile, day: Date) -> Advice {
    advice::for_you(&profile, day)
}

#[tauri::command]
fn adapt(moves: Vec<Move>, profile: HealthProfile) -> Vec<AdaptedMove> {
    moves::adapt(&moves, &profile)
}

#[tauri::command]
fn templates() -> Vec<Template> {
    templates::TEMPLATES.to_vec()
}

#[tauri::command]
fn template_week(id: String, week: u32) -> Result<Vec<Option<Session>>, String> {
    templates::week(&id, week).ok_or_else(|| format!("No plan called {id}"))
}

#[tauri::command]
fn rings(log: DayLog, workout_goal: u32, steps_goal: u32, water_goal: u32) -> Rings {
    progress::rings(&log, workout_goal, steps_goal, water_goal)
}

#[tauri::command]
fn streak(logs: Vec<DayLog>, today: Date) -> u32 {
    progress::streak(&logs, today)
}

#[tauri::command]
fn crew_streak(members: Vec<Vec<DayLog>>, today: Date) -> u32 {
    progress::crew_streak(&members, today)
}

#[tauri::command]
fn totals(logs: Vec<DayLog>, from: Date, to: Date) -> Totals {
    progress::totals(&logs, from, to)
}

#[tauri::command]
fn weekly_minutes(logs: Vec<DayLog>, last_monday: Date, weeks: u32) -> Vec<u32> {
    progress::weekly_minutes(&logs, last_monday, weeks.min(104))
}

#[tauri::command]
fn on_track(done: f64, target: f64, start: Date, end: Date, today: Date) -> bool {
    progress::on_track(done, target, start, end, today)
}

#[tauri::command]
fn water_ml(profile: HealthProfile) -> u32 {
    meals::water_ml(&profile)
}

#[tauri::command]
fn week_meals(profile: HealthProfile, start: Date) -> Vec<(Date, Vec<MealPick>)> {
    meals::week_plan(&profile, start)
}

#[tauri::command]
fn calorie_plan(profile: HealthProfile, today: Date) -> CaloriePlan {
    calories::plan(&profile, today)
}

#[tauri::command]
fn custom_week(spec: PlanSpec, week: u32) -> Vec<Option<Session>> {
    custom::week(&spec, week)
}

#[tauri::command]
fn plan_name(spec: PlanSpec) -> String {
    custom::name(&spec).to_string()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_mobilekit::init())
        .invoke_handler(tauri::generate_handler![
            advice,
            adapt,
            templates,
            template_week,
            rings,
            streak,
            crew_streak,
            totals,
            weekly_minutes,
            on_track,
            water_ml,
            week_meals,
            calorie_plan,
            custom_week,
            plan_name
        ])
        .run(tauri::generate_context!())
        .expect("error while running FitTogether");
}
