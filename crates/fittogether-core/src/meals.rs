//! Meal suggestions that respect a person's diet and allergies and lean towards what
//! public health advice suggests for their conditions (less salt with high blood
//! pressure, slow-release carbs with type 2 diabetes, and so on). General guidance only.

use crate::date::Date;
use crate::profile::{Allergen, Condition, Diet, HealthProfile};
use serde::Serialize;

#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Slot {
    Breakfast,
    Lunch,
    Snack,
    Dinner,
}

impl Slot {
    pub const ALL: [Slot; 4] = [Slot::Breakfast, Slot::Lunch, Slot::Snack, Slot::Dinner];
    pub fn label(self) -> &'static str {
        match self {
            Slot::Breakfast => "Breakfast",
            Slot::Lunch => "Lunch",
            Slot::Snack => "Snack",
            Slot::Dinner => "Dinner",
        }
    }
}

#[allow(dead_code)] // not every kind is in the library yet
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
enum Animal {
    None,
    Dairy,     // dairy and/or eggs, no flesh
    Poultry,
    RedMeat,
    Pork,
    Fish,
    Shellfish,
}

#[allow(dead_code)]
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
enum Gi {
    Low,
    Medium,
    High,
}

/// One dish in the library. Sodium is per serving in mg, cooked without added salt at the table.
struct Meal {
    name: &'static str,
    slot: Slot,
    kcal: u32,
    protein: u32,
    sodium: u32,
    fibre: u32,
    gi: Gi,
    sat_fat_low: bool,
    potassium: bool,
    omega3: bool,
    iron: bool,
    animal: Animal,
    meat_with_dairy: bool,
    allergens: &'static [Allergen],
    /// Not advised in pregnancy (raw or high-mercury fish, unpasteurised cheese, liver).
    pregnancy_avoid: bool,
}

use Allergen::*;

macro_rules! meal {
    ($name:expr, $slot:ident, $kcal:expr, $p:expr, $na:expr, $fib:expr, $gi:ident, $sf:expr, $k:expr, $o3:expr, $fe:expr, $an:ident, $al:expr) => {
        Meal { name: $name, slot: Slot::$slot, kcal: $kcal, protein: $p, sodium: $na, fibre: $fib, gi: Gi::$gi, sat_fat_low: $sf, potassium: $k, omega3: $o3, iron: $fe, animal: Animal::$an, meat_with_dairy: false, allergens: $al, pregnancy_avoid: false }
    };
}

#[rustfmt::skip]
static MEALS: &[Meal] = &[
    // name, slot, kcal, protein g, sodium mg, fibre g, GI, low sat fat, potassium, omega-3, iron, animal, allergens
    meal!("Overnight oats, berries & flax", Breakfast, 380, 12, 120, 9, Low, true, false, true, false, None, &[Gluten]),
    meal!("Greek yoghurt, berries & walnuts", Breakfast, 320, 20, 80, 5, Low, false, false, true, false, Dairy, &[Dairy, TreeNuts]),
    meal!("Spinach & tomato omelette, wholegrain toast", Breakfast, 420, 26, 560, 6, Medium, false, true, false, true, Dairy, &[Eggs, Gluten]),
    meal!("Tofu scramble with peppers on rye", Breakfast, 400, 24, 380, 8, Low, true, false, false, true, None, &[Soy, Gluten]),
    meal!("Banana & peanut butter on wholegrain toast", Breakfast, 390, 13, 300, 7, Medium, true, true, false, false, None, &[Peanuts, Gluten]),
    meal!("Chia pudding with mango & coconut", Breakfast, 340, 9, 60, 11, Low, false, true, true, false, None, &[]),
    meal!("Moong dal chilla with mint yoghurt", Breakfast, 360, 18, 320, 8, Low, true, true, false, true, Dairy, &[Dairy]),
    meal!("Shakshuka with wholegrain pita", Breakfast, 410, 22, 640, 7, Medium, false, true, false, true, Dairy, &[Eggs, Gluten]),
    meal!("Buckwheat porridge, apple & cinnamon", Breakfast, 330, 10, 40, 8, Low, true, true, false, true, None, &[]),
    meal!("Brown rice congee with chicken, ginger & greens", Breakfast, 380, 25, 480, 4, Medium, true, true, false, false, Poultry, &[]),
    meal!("Cottage cheese, tomato & cucumber on rye", Breakfast, 340, 22, 560, 6, Low, true, true, false, false, Dairy, &[Dairy, Gluten]),

    meal!("Chickpea quinoa bowl, lemon-tahini", Lunch, 520, 20, 350, 12, Low, true, true, false, true, None, &[Sesame]),
    meal!("Lentil & vegetable soup, wholegrain roll", Lunch, 450, 22, 480, 13, Low, true, true, false, true, None, &[Gluten]),
    meal!("Grilled chicken salad with beans & olive oil", Lunch, 480, 38, 450, 9, Low, true, true, false, false, Poultry, &[]),
    meal!("Cooked salmon poke bowl with brown rice", Lunch, 560, 32, 650, 5, Medium, true, true, true, false, Fish, &[Fish, Soy, Sesame]),
    meal!("Black bean & sweet potato bowl", Lunch, 540, 18, 380, 15, Low, true, true, false, true, None, &[]),
    meal!("Falafel wrap with salad & hummus", Lunch, 560, 18, 880, 10, Medium, true, false, false, true, None, &[Gluten, Sesame]),
    meal!("Mediterranean lentil salad with feta", Lunch, 470, 22, 520, 11, Low, false, true, false, true, Dairy, &[Dairy]),
    meal!("Tofu & vegetable stir-fry, brown rice", Lunch, 500, 24, 560, 7, Medium, true, false, false, true, None, &[Soy]),
    meal!("Turkey & avocado wholegrain sandwich", Lunch, 480, 30, 860, 8, Medium, true, true, false, false, Poultry, &[Gluten]),
    meal!("Paneer & vegetable wholewheat wrap", Lunch, 520, 24, 540, 7, Medium, false, false, false, false, Dairy, &[Dairy, Gluten]),
    meal!("Beef & barley vegetable soup", Lunch, 480, 30, 620, 9, Low, false, true, false, true, RedMeat, &[Gluten]),

    meal!("Greek yoghurt, banana & walnuts", Snack, 240, 14, 60, 3, Low, false, true, true, false, Dairy, &[Dairy, TreeNuts]),
    meal!("Apple & almond butter", Snack, 220, 6, 5, 5, Low, true, true, false, false, None, &[TreeNuts]),
    meal!("Hummus & vegetable sticks", Snack, 180, 6, 240, 6, Low, true, true, false, false, None, &[Sesame]),
    meal!("Crunchy roasted chickpeas", Snack, 160, 8, 120, 6, Low, true, false, false, true, None, &[]),
    meal!("Edamame with lemon", Snack, 150, 12, 10, 5, Low, true, true, false, true, None, &[Soy]),
    meal!("Unsalted mixed nuts & an orange", Snack, 230, 6, 5, 5, Low, false, true, true, false, None, &[TreeNuts]),
    meal!("Cottage cheese & pineapple", Snack, 180, 14, 380, 1, Low, true, false, false, false, Dairy, &[Dairy]),
    meal!("Boiled egg & cherry tomatoes", Snack, 120, 7, 80, 1, Low, false, true, false, false, Dairy, &[Eggs]),
    meal!("Pumpkin seeds & berries", Snack, 180, 8, 10, 4, Low, true, true, false, true, None, &[]),
    meal!("Banana & soy milk", Snack, 200, 8, 100, 3, Medium, true, true, false, false, None, &[Soy]),

    meal!("Lentil & spinach stew, brown rice", Dinner, 560, 24, 420, 14, Low, true, true, false, true, None, &[]),
    meal!("Baked salmon, quinoa & greens", Dinner, 580, 38, 300, 6, Low, true, true, true, false, Fish, &[Fish]),
    meal!("Chicken & vegetable traybake, sweet potato", Dinner, 560, 40, 400, 8, Medium, true, true, false, false, Poultry, &[]),
    meal!("Vegetable & bean chilli", Dinner, 520, 22, 480, 16, Low, true, true, false, true, None, &[]),
    meal!("Tofu, broccoli & cashew stir-fry, soba", Dinner, 580, 26, 620, 7, Medium, true, true, false, true, None, &[Soy, TreeNuts, Gluten]),
    meal!("Wholewheat pasta, tomato, white beans & spinach", Dinner, 560, 22, 420, 12, Medium, true, true, false, true, None, &[Gluten]),
    meal!("Grilled fish tacos with cabbage slaw", Dinner, 520, 32, 520, 8, Medium, true, true, true, false, Fish, &[Fish]),
    meal!("Chana masala with brown rice", Dinner, 540, 18, 460, 13, Low, true, true, false, true, None, &[]),
    meal!("Lean beef & vegetable stir-fry, brown rice", Dinner, 580, 36, 640, 6, Medium, false, true, false, true, RedMeat, &[Soy]),
    meal!("Stuffed peppers with quinoa, black beans & cheese", Dinner, 500, 22, 440, 11, Low, false, true, false, true, Dairy, &[Dairy]),
    meal!("Prawn & vegetable brown-rice paella", Dinner, 560, 30, 680, 6, Medium, true, true, false, false, Shellfish, &[Shellfish]),
    meal!("Turkey meatballs, courgetti & tomato sauce", Dinner, 480, 36, 520, 7, Low, true, true, false, true, Poultry, &[Eggs]),
];

fn fits_diet(m: &Meal, diet: Diet) -> bool {
    match diet {
        Diet::Everything => true,
        Diet::Vegan => m.animal == Animal::None,
        Diet::Vegetarian => matches!(m.animal, Animal::None | Animal::Dairy),
        Diet::Pescatarian => matches!(m.animal, Animal::None | Animal::Dairy | Animal::Fish | Animal::Shellfish),
        Diet::Halal => m.animal != Animal::Pork,
        Diet::Kosher => !matches!(m.animal, Animal::Pork | Animal::Shellfish) && !m.meat_with_dairy,
    }
}

fn allowed(m: &Meal, p: &HealthProfile) -> bool {
    fits_diet(m, p.diet)
        && !m.allergens.iter().any(|a| p.allergies.contains(a))
        && !(p.has(Condition::Pregnancy) && m.pregnancy_avoid)
}

/// Higher is better for this person. Meals over the salt cap with high blood pressure
/// are only used when nothing else fits.
fn score(m: &Meal, p: &HealthProfile) -> i32 {
    let mut s = (m.fibre as i32).min(12) + (m.protein as i32 / 4);
    if p.has(Condition::HighBloodPressure) {
        s += 12 - (m.sodium as i32 / 60);
        if m.potassium {
            s += 6;
        }
        if m.sodium > 700 {
            s -= 40;
        }
    }
    if p.has(Condition::Type2Diabetes) || p.has(Condition::Pcos) {
        s += match m.gi {
            Gi::Low => 8,
            Gi::Medium => 0,
            Gi::High => -15,
        };
        if p.has(Condition::Pcos) && m.protein >= 20 {
            s += 4;
        }
    }
    if p.has(Condition::HighCholesterol) {
        if m.sat_fat_low {
            s += 6;
        } else {
            s -= 6;
        }
        if m.omega3 {
            s += 3;
        }
        if m.animal == Animal::RedMeat {
            s -= 5;
        }
    }
    if p.has(Condition::Pregnancy) && m.iron {
        s += 4;
    }
    if (p.has(Condition::KneePain) || p.has(Condition::LowerBackPain)) && m.omega3 {
        s += 2;
    }
    s
}

/// The one-line reason shown under a suggestion.
fn why(m: &Meal, p: &HealthProfile) -> String {
    if p.has(Condition::HighBloodPressure) {
        if m.potassium && m.sodium <= 500 {
            return "Potassium-rich and low in salt".into();
        }
        if m.sodium <= 300 {
            return "Very little salt".into();
        }
    }
    if (p.has(Condition::Type2Diabetes) || p.has(Condition::Pcos)) && m.gi == Gi::Low {
        return if m.fibre >= 8 { "Slow-release carbs and plenty of fibre".into() } else { "Slow-release carbs for steadier blood sugar".into() };
    }
    if p.has(Condition::HighCholesterol) && m.sat_fat_low {
        return if m.omega3 { "Low in saturated fat, with omega-3".into() } else { "Low in saturated fat".into() };
    }
    if p.has(Condition::Pregnancy) && m.iron {
        return "Iron and folate for pregnancy".into();
    }
    if m.omega3 {
        return "Omega-3 fats".into();
    }
    if m.fibre >= 10 {
        return "High in fibre".into();
    }
    if m.protein >= 25 {
        return format!("{} g protein", m.protein);
    }
    "Balanced and filling".into()
}

#[derive(Clone, Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct MealPick {
    pub slot: Slot,
    pub when: &'static str,
    pub name: &'static str,
    pub kcal: u32,
    pub protein: u32,
    pub sodium: u32,
    pub why: String,
}

/// Up to `count` different suggestions for one slot on one day, best first after a daily rotation.
pub fn options(p: &HealthProfile, slot: Slot, day: Date, count: usize) -> Vec<MealPick> {
    let mut list: Vec<&Meal> = MEALS.iter().filter(|m| m.slot == slot && allowed(m, p)).collect();
    list.sort_by(|a, b| score(b, p).cmp(&score(a, p)).then(a.name.cmp(b.name)));
    // Rotate among the best few so the same meal doesn't come up every day.
    let pool = list.len().min(4);
    if pool > 1 {
        let start = (day.number().rem_euclid(pool as i64) as usize + slot as usize) % pool;
        list[..pool].rotate_left(start);
    }
    list.into_iter()
        .take(count)
        .map(|m| MealPick { slot, when: slot.label(), name: m.name, kcal: m.kcal, protein: m.protein, sodium: m.sodium, why: why(m, p) })
        .collect()
}

/// One suggestion per slot for the day.
pub fn day_plan(p: &HealthProfile, day: Date) -> Vec<MealPick> {
    Slot::ALL.iter().filter_map(|&s| options(p, s, day, 1).into_iter().next()).collect()
}

/// A week of meals (Pro): day by day from `start`.
pub fn week_plan(p: &HealthProfile, start: Date) -> Vec<(Date, Vec<MealPick>)> {
    (0..7).map(|i| (start.add(i), day_plan(p, start.add(i)))).collect()
}

#[derive(Clone, Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Target {
    pub label: &'static str,
    pub value: String,
}

/// Daily targets shown above the meals.
pub fn targets(p: &HealthProfile) -> Vec<Target> {
    let salt = if p.has(Condition::HighBloodPressure) { "< 1,500 mg" } else { "< 2,300 mg" };
    let kg = p.weight_kg.unwrap_or(70.0).clamp(30.0, 250.0);
    let per_kg = if p.has(Condition::Pregnancy) { 1.1 } else { 1.0 };
    let protein = ((kg * per_kg / 5.0).round() * 5.0) as u32;
    let mut litres = (kg * 0.030 * 4.0).round() / 4.0;
    if p.has(Condition::Pregnancy) {
        litres += 0.25;
    }
    let litres = litres.clamp(1.5, 3.5);
    let water = if (litres * 2.0).fract() == 0.0 { format!("{litres} L") } else { format!("{litres:.2} L") };
    vec![
        Target { label: "Salt", value: salt.into() },
        Target { label: "Protein", value: format!("~{protein} g") },
        Target { label: "Water", value: water },
    ]
}

/// Water target in millilitres (for the Today ring).
pub fn water_ml(p: &HealthProfile) -> u32 {
    let kg = p.weight_kg.unwrap_or(70.0).clamp(30.0, 250.0);
    let mut litres = (kg * 0.030 * 4.0).round() / 4.0;
    if p.has(Condition::Pregnancy) {
        litres += 0.25;
    }
    (litres.clamp(1.5, 3.5) * 1000.0).round() as u32
}

/// Every dish in the library, for tests and the "swap meal" list.
pub fn library_size() -> usize {
    MEALS.len()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::profile::HealthProfile;

    fn alex() -> HealthProfile {
        HealthProfile {
            weight_kg: Some(72.0),
            conditions: vec![Condition::HighBloodPressure, Condition::KneePain],
            diet: Diet::Vegetarian,
            allergies: vec![Allergen::Peanuts],
            ..Default::default()
        }
    }

    #[test]
    fn day_plan_respects_diet_allergies_and_salt() {
        let p = alex();
        for i in 0..21 {
            let plan = day_plan(&p, Date::new(2026, 12, 1).unwrap().add(i));
            assert_eq!(plan.len(), 4);
            for m in &plan {
                let meal = MEALS.iter().find(|x| x.name == m.name).unwrap();
                assert!(matches!(meal.animal, Animal::None | Animal::Dairy), "{} is not vegetarian", m.name);
                assert!(!meal.allergens.contains(&Peanuts), "{} has peanuts", m.name);
                assert!(m.sodium <= 700, "{} is too salty for high blood pressure", m.name);
            }
        }
    }

    #[test]
    fn rotates_from_day_to_day() {
        let p = alex();
        let d = Date::new(2026, 12, 30).unwrap();
        let names: std::collections::HashSet<_> = (0..4).map(|i| day_plan(&p, d.add(i))[0].name).collect();
        assert!(names.len() >= 2, "breakfast should vary across days");
    }

    #[test]
    fn vegan_with_many_allergies_still_gets_food() {
        let p = HealthProfile {
            diet: Diet::Vegan,
            allergies: vec![Gluten, Soy, TreeNuts, Sesame, Peanuts],
            ..Default::default()
        };
        let plan = day_plan(&p, Date::new(2027, 1, 1).unwrap());
        assert_eq!(plan.len(), 4, "{plan:?}");
    }

    #[test]
    fn diabetes_prefers_low_gi() {
        let p = HealthProfile { conditions: vec![Condition::Type2Diabetes], ..Default::default() };
        for i in 0..14 {
            for m in day_plan(&p, Date::new(2026, 12, 1).unwrap().add(i)) {
                let meal = MEALS.iter().find(|x| x.name == m.name).unwrap();
                assert_ne!(meal.gi, Gi::High);
            }
        }
        let why = day_plan(&p, Date::new(2026, 12, 1).unwrap())[0].why.clone();
        assert!(why.contains("Slow-release"), "{why}");
    }

    #[test]
    fn kosher_and_halal() {
        let k = HealthProfile { diet: Diet::Kosher, ..Default::default() };
        let h = HealthProfile { diet: Diet::Halal, ..Default::default() };
        for m in MEALS {
            if m.animal == Animal::Shellfish {
                assert!(!fits_diet(m, k.diet));
            }
            if m.animal == Animal::Pork {
                assert!(!fits_diet(m, h.diet));
            }
        }
    }

    #[test]
    fn targets_follow_profile() {
        let t = targets(&alex());
        assert_eq!(t[0].value, "< 1,500 mg");
        assert_eq!(t[1].value, "~70 g");
        assert_eq!(t[2].value, "2.25 L");
        let none = targets(&HealthProfile::default());
        assert_eq!(none[0].value, "< 2,300 mg");
        assert_eq!(water_ml(&alex()), 2250);
    }

    #[test]
    fn every_slot_has_enough_choice() {
        for s in Slot::ALL {
            assert!(MEALS.iter().filter(|m| m.slot == s).count() >= 10);
        }
        assert!(library_size() >= 40);
    }
}
