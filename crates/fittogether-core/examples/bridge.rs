//! The app's engine commands over stdin/stdout, for running the screens in a plain browser
//! with the real engine (store screenshots, design checks). One request per line:
//! `<command>\t<JSON args, camelCase as the app sends them>`; one JSON answer per line.
//! The commands match src-tauri/src/lib.rs.

use fittogether_core::{advice, calories, custom, meals, moves, progress, templates, Date, HealthProfile};
use serde::de::DeserializeOwned;
use serde_json::{json, Value};
use std::io::{self, BufRead, Write};

fn arg<T: DeserializeOwned>(args: &Value, key: &str) -> Result<T, String> {
    serde_json::from_value(args.get(key).cloned().unwrap_or(Value::Null)).map_err(|e| format!("{key}: {e}"))
}

fn run(cmd: &str, a: &Value) -> Result<Value, String> {
    let to = |v: Result<Value, serde_json::Error>| v.map_err(|e| e.to_string());
    match cmd {
        "advice" => {
            let p: HealthProfile = arg(a, "profile")?;
            let d: Date = arg(a, "day")?;
            to(serde_json::to_value(advice::for_you(&p, d)))
        }
        "adapt" => {
            let m: Vec<moves::Move> = arg(a, "moves")?;
            let p: HealthProfile = arg(a, "profile")?;
            to(serde_json::to_value(moves::adapt(&m, &p)))
        }
        "templates" => to(serde_json::to_value(templates::TEMPLATES)),
        "calorie_plan" => {
            let p: HealthProfile = arg(a, "profile")?;
            to(serde_json::to_value(calories::plan(&p, arg(a, "today")?)))
        }
        "custom_week" => {
            let s: custom::PlanSpec = arg(a, "spec")?;
            to(serde_json::to_value(custom::week(&s, arg(a, "week")?)))
        }
        "plan_name" => {
            let s: custom::PlanSpec = arg(a, "spec")?;
            Ok(json!(custom::name(&s)))
        }
        "template_week" => {
            let id: String = arg(a, "id")?;
            let w: u32 = arg(a, "week")?;
            let week = templates::week(&id, w).ok_or_else(|| format!("No plan called {id}"))?;
            to(serde_json::to_value(week))
        }
        "rings" => {
            let log: progress::DayLog = arg(a, "log")?;
            to(serde_json::to_value(progress::rings(&log, arg(a, "workoutGoal")?, arg(a, "stepsGoal")?, arg(a, "waterGoal")?)))
        }
        "streak" => {
            let logs: Vec<progress::DayLog> = arg(a, "logs")?;
            Ok(json!(progress::streak(&logs, arg(a, "today")?)))
        }
        "crew_streak" => {
            let m: Vec<Vec<progress::DayLog>> = arg(a, "members")?;
            Ok(json!(progress::crew_streak(&m, arg(a, "today")?)))
        }
        "totals" => {
            let logs: Vec<progress::DayLog> = arg(a, "logs")?;
            to(serde_json::to_value(progress::totals(&logs, arg(a, "from")?, arg(a, "to")?)))
        }
        "weekly_minutes" => {
            let logs: Vec<progress::DayLog> = arg(a, "logs")?;
            let weeks: u32 = arg(a, "weeks")?;
            Ok(json!(progress::weekly_minutes(&logs, arg(a, "lastMonday")?, weeks.min(104))))
        }
        "on_track" => Ok(json!(progress::on_track(
            arg(a, "done")?,
            arg(a, "target")?,
            arg(a, "start")?,
            arg(a, "end")?,
            arg(a, "today")?
        ))),
        "water_ml" => {
            let p: HealthProfile = arg(a, "profile")?;
            Ok(json!(meals::water_ml(&p)))
        }
        "week_meals" => {
            let p: HealthProfile = arg(a, "profile")?;
            to(serde_json::to_value(meals::week_plan(&p, arg(a, "start")?)))
        }
        _ => Err(format!("unknown command {cmd}")),
    }
}

fn main() {
    let stdin = io::stdin();
    let mut out = io::stdout().lock();
    for line in stdin.lock().lines() {
        let Ok(line) = line else { break };
        let (cmd, args) = line.split_once('\t').unwrap_or((line.as_str(), "{}"));
        let args: Value = serde_json::from_str(args).unwrap_or(Value::Null);
        let answer = match run(cmd, &args) {
            Ok(v) => json!({ "ok": v }),
            Err(e) => json!({ "error": e }),
        };
        let _ = writeln!(out, "{answer}");
        let _ = out.flush();
    }
}
