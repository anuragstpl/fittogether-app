//! What a person tells FitTogether about their body, health and food. It stays on their
//! account only: crews never see it (the database enforces that, see supabase/).

use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, PartialEq, Eq, Hash, Debug, Serialize, Deserialize, PartialOrd, Ord)]
#[serde(rename_all = "snake_case")]
pub enum Condition {
    HighBloodPressure,
    Type2Diabetes,
    KneePain,
    LowerBackPain,
    Asthma,
    HighCholesterol,
    Pcos,
    Thyroid,
    Pregnancy,
}

impl Condition {
    pub const ALL: [Condition; 9] = [
        Condition::HighBloodPressure,
        Condition::Type2Diabetes,
        Condition::KneePain,
        Condition::LowerBackPain,
        Condition::Asthma,
        Condition::HighCholesterol,
        Condition::Pcos,
        Condition::Thyroid,
        Condition::Pregnancy,
    ];

    pub fn label(self) -> &'static str {
        match self {
            Condition::HighBloodPressure => "High blood pressure",
            Condition::Type2Diabetes => "Type 2 diabetes",
            Condition::KneePain => "Knee pain",
            Condition::LowerBackPain => "Lower back pain",
            Condition::Asthma => "Asthma",
            Condition::HighCholesterol => "High cholesterol",
            Condition::Pcos => "PCOS",
            Condition::Thyroid => "Thyroid condition",
            Condition::Pregnancy => "Pregnant or postpartum",
        }
    }

    /// Words used in "Swapped in for …".
    pub fn short(self) -> &'static str {
        match self {
            Condition::HighBloodPressure => "blood pressure",
            Condition::Type2Diabetes => "blood sugar",
            Condition::KneePain => "knee pain",
            Condition::LowerBackPain => "back pain",
            Condition::Asthma => "asthma",
            Condition::HighCholesterol => "cholesterol",
            Condition::Pcos => "PCOS",
            Condition::Thyroid => "thyroid",
            Condition::Pregnancy => "pregnancy",
        }
    }
}

#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum Diet {
    #[default]
    Everything,
    Vegetarian,
    Vegan,
    Pescatarian,
    Halal,
    Kosher,
    // Only in `diets` (the list), never in the single `diet` that app 1.0.0 also reads.
    Keto,
    Paleo,
    DairyFree,
    GlutenFree,
    Organic,
    SugarFree,
    LowSugar,
    IntermittentFasting,
}

impl Diet {
    pub fn label(self) -> &'static str {
        match self {
            Diet::Everything => "Everything",
            Diet::Vegetarian => "Vegetarian",
            Diet::Vegan => "Vegan",
            Diet::Pescatarian => "Pescatarian",
            Diet::Halal => "Halal",
            Diet::Kosher => "Kosher",
            Diet::Keto => "Keto",
            Diet::Paleo => "Paleo",
            Diet::DairyFree => "Dairy-free",
            Diet::GlutenFree => "Gluten-free",
            Diet::Organic => "Organic",
            Diet::SugarFree => "Sugar-free",
            Diet::LowSugar => "Low sugar",
            Diet::IntermittentFasting => "Intermittent fasting",
        }
    }
}

/// The six activity levels people choose from (calorie maths uses their multipliers).
#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ActivityLevel {
    Sedentary,
    Light,
    Moderate,
    Active,
    VeryActive,
    ExtraActive,
}

impl ActivityLevel {
    /// Multipliers on the basal rate for each level (Mifflin-St Jeor TDEE).
    pub fn factor(self) -> f32 {
        match self {
            ActivityLevel::Sedentary => 1.2,
            ActivityLevel::Light => 1.375,
            ActivityLevel::Moderate => 1.465,
            ActivityLevel::Active => 1.55,
            ActivityLevel::VeryActive => 1.725,
            ActivityLevel::ExtraActive => 1.9,
        }
    }
}

#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Sex {
    Female,
    Male,
}

/// When someone stops and starts eating, as "19:00" and "11:00".
#[derive(Clone, Debug, Serialize, Deserialize, Default, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct Fasting {
    pub start: String,
    pub end: String,
}

/// Minutes after midnight for "HH:MM".
pub fn clock_minutes(t: &str) -> Option<u32> {
    let (h, m) = t.trim().split_once(':')?;
    let (h, m): (u32, u32) = (h.parse().ok()?, m.get(..2).unwrap_or(m).parse().ok()?);
    (h < 24 && m < 60).then_some(h * 60 + m)
}

impl Fasting {
    /// Hours from the start of the fast to its end, across midnight.
    pub fn hours(&self) -> Option<f32> {
        let (s, e) = (clock_minutes(&self.start)?, clock_minutes(&self.end)?);
        let mins = (e + 1440 - s) % 1440;
        Some(if mins == 0 { 24.0 } else { mins as f32 / 60.0 })
    }
    /// Whether a meal at `minute` (after midnight) falls inside the eating window.
    pub fn can_eat_at(&self, minute: u32) -> bool {
        let (Some(s), Some(e)) = (clock_minutes(&self.start), clock_minutes(&self.end)) else { return true };
        // Eating runs from the end of the fast (e) to the start of the next one (s).
        if e <= s { minute >= e && minute < s } else { minute >= e || minute < s }
    }
}

#[derive(Clone, Copy, PartialEq, Eq, Hash, Debug, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Allergen {
    Peanuts,
    TreeNuts,
    Dairy,
    Eggs,
    Gluten,
    Soy,
    Fish,
    Shellfish,
    Sesame,
}

impl Allergen {
    pub fn label(self) -> &'static str {
        match self {
            Allergen::Peanuts => "peanuts",
            Allergen::TreeNuts => "tree nuts",
            Allergen::Dairy => "dairy",
            Allergen::Eggs => "eggs",
            Allergen::Gluten => "gluten",
            Allergen::Soy => "soy",
            Allergen::Fish => "fish",
            Allergen::Shellfish => "shellfish",
            Allergen::Sesame => "sesame",
        }
    }
}

#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum Activity {
    Sedentary,
    #[default]
    Light,
    Moderate,
    Active,
}

#[derive(Clone, Debug, Serialize, Deserialize, Default, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct HealthProfile {
    pub age: Option<u32>,
    pub height_cm: Option<f32>,
    pub weight_kg: Option<f32>,
    /// The four levels app 1.0.0 knows; `activity_level` (six levels) wins when set.
    pub activity: Activity,
    pub activity_level: Option<ActivityLevel>,
    pub sex: Option<Sex>,
    pub conditions: Vec<Condition>,
    /// The main eating pattern (one of the first six), kept for app 1.0.0.
    pub diet: Diet,
    /// Every eating preference picked, several at once.
    pub diets: Vec<Diet>,
    pub fasting: Option<Fasting>,
    pub allergies: Vec<Allergen>,
    /// Allergies typed under "Other".
    pub allergies_other: String,
    pub target_kg: Option<f32>,
    pub target_bmi: Option<f32>,
    pub target_date: Option<crate::date::Date>,
    /// Goal keys from "What are you working towards?" (lose, strong, run, move, ease, energy,
    /// toned, burn_fat, build_muscle, firmness, blood_sugar).
    pub goals: Vec<String>,
    pub days_per_week: Option<u32>,
    pub minutes: Option<u32>,
    /// Body areas to focus on; empty or "full" means the whole body.
    pub areas: Vec<String>,
    /// Which way to make the calorie deficit: "more", "balanced" or "less".
    pub scenario: Option<String>,
}

impl HealthProfile {
    pub fn level(&self) -> ActivityLevel {
        self.activity_level.unwrap_or(match self.activity {
            Activity::Sedentary => ActivityLevel::Sedentary,
            Activity::Light => ActivityLevel::Light,
            Activity::Moderate => ActivityLevel::Moderate,
            Activity::Active => ActivityLevel::Active,
        })
    }

    /// Every diet that applies, the single legacy one included.
    pub fn all_diets(&self) -> Vec<Diet> {
        let mut v = self.diets.clone();
        if self.diet != Diet::Everything && !v.contains(&self.diet) {
            v.push(self.diet);
        }
        v.retain(|d| *d != Diet::Everything);
        v
    }

    pub fn eats(&self, d: Diet) -> bool {
        self.all_diets().contains(&d)
    }

    pub fn wants(&self, goal: &str) -> bool {
        self.goals.iter().any(|g| g == goal)
    }

    /// Words from "Other" allergies that don't map to a known allergen (to keep out of meal names).
    pub fn other_allergy_words(&self) -> Vec<String> {
        self.allergies_other
            .split([',', ';', '/', '\n'])
            .map(|w| w.trim().to_lowercase())
            .filter(|w| w.chars().count() >= 3 && HealthProfile::parse_allergies(w).is_empty())
            .collect()
    }

    /// Known allergens, including ones typed under "Other".
    pub fn all_allergens(&self) -> Vec<Allergen> {
        let mut v = self.allergies.clone();
        for a in HealthProfile::parse_allergies(&self.allergies_other) {
            if !v.contains(&a) {
                v.push(a);
            }
        }
        v
    }

    pub fn has(&self, c: Condition) -> bool {
        self.conditions.contains(&c)
    }

    /// Conditions in a fixed order, without repeats.
    pub fn sorted_conditions(&self) -> Vec<Condition> {
        let mut v = self.conditions.clone();
        v.sort();
        v.dedup();
        v
    }

    /// Typed allergy text ("peanuts, Sesame") to allergens; unknown words are ignored.
    pub fn parse_allergies(text: &str) -> Vec<Allergen> {
        let mut out = Vec::new();
        for part in text.split([',', ';', '/', '\n']) {
            let w = part.trim().to_lowercase();
            let a = match w.as_str() {
                "" => continue,
                s if s.starts_with("peanut") => Allergen::Peanuts,
                s if s.contains("tree nut") || s == "nuts" || s.starts_with("almond") || s.starts_with("cashew") || s.starts_with("walnut") || s.starts_with("hazelnut") || s.starts_with("pistachio") || s.starts_with("pecan") => Allergen::TreeNuts,
                s if s.starts_with("dairy") || s.starts_with("milk") || s.starts_with("lactose") => Allergen::Dairy,
                s if s.starts_with("egg") => Allergen::Eggs,
                s if s.starts_with("gluten") || s.starts_with("wheat") || s.starts_with("coeliac") || s.starts_with("celiac") => Allergen::Gluten,
                s if s.starts_with("soy") || s.starts_with("soya") => Allergen::Soy,
                s if s.starts_with("fish") => Allergen::Fish,
                s if s.starts_with("shellfish") || s.starts_with("shrimp") || s.starts_with("prawn") || s.starts_with("crab") || s.starts_with("lobster") => Allergen::Shellfish,
                s if s.starts_with("sesame") || s.starts_with("tahini") => Allergen::Sesame,
                _ => continue,
            };
            if !out.contains(&a) {
                out.push(a);
            }
        }
        out
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_typed_allergies() {
        assert_eq!(HealthProfile::parse_allergies("Peanuts"), vec![Allergen::Peanuts]);
        assert_eq!(
            HealthProfile::parse_allergies("almonds, milk; prawns / Tahini, unicorns"),
            vec![Allergen::TreeNuts, Allergen::Dairy, Allergen::Shellfish, Allergen::Sesame]
        );
        assert!(HealthProfile::parse_allergies("  ").is_empty());
    }

    #[test]
    fn profile_json_round_trip() {
        let p: HealthProfile = serde_json::from_str(
            r#"{"age":34,"heightCm":170,"weightKg":72,"conditions":["high_blood_pressure","knee_pain"],"diet":"vegetarian","allergies":["peanuts"]}"#,
        )
        .unwrap();
        assert!(p.has(Condition::KneePain));
        assert_eq!(p.diet, Diet::Vegetarian);
        assert_eq!(p.activity, Activity::Light);
        let back: HealthProfile = serde_json::from_str(&serde_json::to_string(&p).unwrap()).unwrap();
        assert_eq!(back, p);
    }

    #[test]
    fn new_fields_and_legacy_activity() {
        let p: HealthProfile = serde_json::from_str(
            r#"{"activity":"moderate","diet":"vegetarian","diets":["keto","dairy_free","vegetarian"],"fasting":{"start":"19:00","end":"11:00"},"allergiesOther":"Strawberries, milk","sex":"female","targetDate":"2027-06-01"}"#,
        )
        .unwrap();
        assert_eq!(p.level(), ActivityLevel::Moderate);
        assert_eq!(p.all_diets(), vec![Diet::Keto, Diet::DairyFree, Diet::Vegetarian]);
        assert_eq!(p.fasting.as_ref().unwrap().hours(), Some(16.0));
        assert!(p.fasting.as_ref().unwrap().can_eat_at(12 * 60 + 30));
        assert!(!p.fasting.as_ref().unwrap().can_eat_at(8 * 60));
        assert_eq!(p.other_allergy_words(), vec!["strawberries".to_string()]);
        assert!(p.all_allergens().contains(&Allergen::Dairy));
        let lvl: HealthProfile = serde_json::from_str(r#"{"activity":"light","activityLevel":"extra_active"}"#).unwrap();
        assert_eq!(lvl.level(), ActivityLevel::ExtraActive);
        let f = Fasting { start: "20:00".into(), end: "12:00".into() };
        assert_eq!(f.hours(), Some(16.0));
        let day = Fasting { start: "08:00".into(), end: "20:00".into() }; // fasting through the day
        assert!(day.can_eat_at(22 * 60) && !day.can_eat_at(12 * 60));
    }
}
