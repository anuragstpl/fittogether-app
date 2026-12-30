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
        }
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
    pub activity: Activity,
    pub conditions: Vec<Condition>,
    pub diet: Diet,
    pub allergies: Vec<Allergen>,
}

impl HealthProfile {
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
}
