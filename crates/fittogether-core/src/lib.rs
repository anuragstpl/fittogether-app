//! FitTogether core: the parts of the app that don't need a network. Health-aware meal and
//! workout advice (general guidance, not medical advice), plan templates, progress maths
//! and units. The app calls these through Tauri commands; the crew data lives in Supabase.

pub mod advice;
pub mod calories;
pub mod custom;
pub mod date;
pub mod meals;
pub mod moves;
pub mod profile;
pub mod progress;
pub mod templates;
pub mod units;

pub use date::Date;
pub use profile::{ActivityLevel, Allergen, Condition, Diet, HealthProfile, Sex};
