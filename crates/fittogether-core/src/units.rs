//! Metric and imperial display. Everything is stored in metric.

use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum Units {
    #[default]
    Metric,
    Imperial,
}

pub fn weight(kg: f32, u: Units) -> String {
    match u {
        Units::Metric => format!("{} kg", trim(kg, 1)),
        Units::Imperial => format!("{} lb", (kg * 2.204_623).round() as i32),
    }
}

pub fn height(cm: f32, u: Units) -> String {
    match u {
        Units::Metric => format!("{} cm", cm.round() as i32),
        Units::Imperial => {
            let inches = (cm / 2.54).round() as i32;
            format!("{}′{}″", inches / 12, inches % 12)
        }
    }
}

pub fn distance(km: f32, u: Units) -> String {
    match u {
        Units::Metric => format!("{} km", trim(km, 1)),
        Units::Imperial => format!("{} mi", trim(km * 0.621_371, 1)),
    }
}

/// Typed weight in the person's units back to kilograms.
pub fn to_kg(value: f32, u: Units) -> f32 {
    match u {
        Units::Metric => value,
        Units::Imperial => value / 2.204_623,
    }
}

/// Feet and inches (or centimetres) back to centimetres.
pub fn to_cm(a: f32, b: f32, u: Units) -> f32 {
    match u {
        Units::Metric => a,
        Units::Imperial => (a * 12.0 + b) * 2.54,
    }
}

fn trim(v: f32, places: usize) -> String {
    let s = format!("{v:.places$}");
    if s.contains('.') { s.trim_end_matches('0').trim_end_matches('.').to_string() } else { s }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn converts_and_formats() {
        assert_eq!(weight(72.0, Units::Metric), "72 kg");
        assert_eq!(weight(71.4, Units::Metric), "71.4 kg");
        assert_eq!(weight(72.0, Units::Imperial), "159 lb");
        assert_eq!(height(170.0, Units::Metric), "170 cm");
        assert_eq!(height(170.0, Units::Imperial), "5′7″");
        assert_eq!(distance(10.0, Units::Imperial), "6.2 mi");
        assert!((to_kg(159.0, Units::Imperial) - 72.12).abs() < 0.05);
        assert!((to_cm(5.0, 7.0, Units::Imperial) - 170.18).abs() < 0.01);
    }
}
