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
    carbs: u32,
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
    tags: &'static [T],
}

/// What a dish contains, for keto, paleo and sugar choices.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
enum T {
    Grain,
    Legume,
    AddedSugar,
    /// Naturally sweet (fruit-heavy): fine for sugar-free, less so for low sugar.
    Sweet,
}

impl Meal {
    fn has(&self, t: T) -> bool {
        self.tags.contains(&t)
    }
    fn fat(&self) -> u32 {
        (self.kcal.saturating_sub(4 * self.protein + 4 * self.carbs) as f32 / 9.0).round() as u32
    }
}

use Allergen::*;

macro_rules! meal {
    ($name:expr, $slot:ident, $kcal:expr, $p:expr, $c:expr, $na:expr, $fib:expr, $gi:ident, $sf:expr, $k:expr, $o3:expr, $fe:expr, $an:ident, $al:expr, $tags:expr) => {
        Meal { name: $name, slot: Slot::$slot, kcal: $kcal, protein: $p, carbs: $c, sodium: $na, fibre: $fib, gi: Gi::$gi, sat_fat_low: $sf, potassium: $k, omega3: $o3, iron: $fe, animal: Animal::$an, meat_with_dairy: false, allergens: $al, pregnancy_avoid: false, tags: $tags }
    };
}

#[rustfmt::skip]
static MEALS: &[Meal] = &[
    // name, slot, kcal, protein g, carbs g, sodium mg, fibre g, GI, low sat fat, potassium, omega-3, iron, animal, allergens, tags
    meal!("Overnight oats, berries & flax", Breakfast, 380, 12, 55, 120, 9, Low, true, false, true, false, None, &[Gluten], &[T::Grain]),
    meal!("Greek yoghurt, berries & walnuts", Breakfast, 320, 20, 22, 80, 5, Low, false, false, true, false, Dairy, &[Dairy, TreeNuts], &[]),
    meal!("Spinach & tomato omelette, wholegrain toast", Breakfast, 420, 26, 28, 560, 6, Medium, false, true, false, true, Dairy, &[Eggs, Gluten], &[T::Grain]),
    meal!("Tofu scramble with peppers on rye", Breakfast, 400, 24, 32, 380, 8, Low, true, false, false, true, None, &[Soy, Gluten], &[T::Grain, T::Legume]),
    meal!("Banana & peanut butter on wholegrain toast", Breakfast, 390, 13, 50, 300, 7, Medium, true, true, false, false, None, &[Peanuts, Gluten], &[T::Grain, T::Legume, T::Sweet]),
    meal!("Chia pudding with mango & coconut", Breakfast, 340, 9, 32, 60, 11, Low, false, true, true, false, None, &[], &[T::Sweet]),
    meal!("Moong dal chilla with mint yoghurt", Breakfast, 360, 18, 42, 320, 8, Low, true, true, false, true, Dairy, &[Dairy], &[T::Legume]),
    meal!("Shakshuka with wholegrain pita", Breakfast, 410, 22, 38, 640, 7, Medium, false, true, false, true, Dairy, &[Eggs, Gluten], &[T::Grain]),
    meal!("Buckwheat porridge, apple & cinnamon", Breakfast, 330, 10, 58, 40, 8, Low, true, true, false, true, None, &[], &[T::Grain, T::Sweet]),
    meal!("Brown rice congee with chicken, ginger & greens", Breakfast, 380, 25, 48, 480, 4, Medium, true, true, false, false, Poultry, &[], &[T::Grain]),
    meal!("Cottage cheese, tomato & cucumber on rye", Breakfast, 340, 22, 30, 560, 6, Low, true, true, false, false, Dairy, &[Dairy, Gluten], &[T::Grain]),

    meal!("Chickpea quinoa bowl, lemon-tahini", Lunch, 520, 20, 70, 350, 12, Low, true, true, false, true, None, &[Sesame], &[T::Grain, T::Legume]),
    meal!("Lentil & vegetable soup, wholegrain roll", Lunch, 450, 22, 68, 480, 13, Low, true, true, false, true, None, &[Gluten], &[T::Grain, T::Legume]),
    meal!("Grilled chicken salad with beans & olive oil", Lunch, 480, 38, 30, 450, 9, Low, true, true, false, false, Poultry, &[], &[T::Legume]),
    meal!("Cooked salmon poke bowl with brown rice", Lunch, 560, 32, 62, 650, 5, Medium, true, true, true, false, Fish, &[Fish, Soy, Sesame], &[T::Grain, T::Legume]),
    meal!("Black bean & sweet potato bowl", Lunch, 540, 18, 82, 380, 15, Low, true, true, false, true, None, &[], &[T::Legume]),
    meal!("Falafel wrap with salad & hummus", Lunch, 560, 18, 70, 880, 10, Medium, true, false, false, true, None, &[Gluten, Sesame], &[T::Grain, T::Legume]),
    meal!("Mediterranean lentil salad with feta", Lunch, 470, 22, 45, 520, 11, Low, false, true, false, true, Dairy, &[Dairy], &[T::Legume]),
    meal!("Tofu & vegetable stir-fry, brown rice", Lunch, 500, 24, 60, 560, 7, Medium, true, false, false, true, None, &[Soy], &[T::Grain, T::Legume]),
    meal!("Turkey & avocado wholegrain sandwich", Lunch, 480, 30, 45, 860, 8, Medium, true, true, false, false, Poultry, &[Gluten], &[T::Grain]),
    meal!("Paneer & vegetable wholewheat wrap", Lunch, 520, 24, 50, 540, 7, Medium, false, false, false, false, Dairy, &[Dairy, Gluten], &[T::Grain]),
    meal!("Beef & barley vegetable soup", Lunch, 480, 30, 45, 620, 9, Low, false, true, false, true, RedMeat, &[Gluten], &[T::Grain]),

    meal!("Greek yoghurt, banana & walnuts", Snack, 240, 14, 28, 60, 3, Low, false, true, true, false, Dairy, &[Dairy, TreeNuts], &[T::Sweet]),
    meal!("Apple & almond butter", Snack, 220, 6, 25, 5, 5, Low, true, true, false, false, None, &[TreeNuts], &[T::Sweet]),
    meal!("Hummus & vegetable sticks", Snack, 180, 6, 18, 240, 6, Low, true, true, false, false, None, &[Sesame], &[T::Legume]),
    meal!("Crunchy roasted chickpeas", Snack, 160, 8, 24, 120, 6, Low, true, false, false, true, None, &[], &[T::Legume]),
    meal!("Edamame with lemon", Snack, 150, 12, 10, 10, 5, Low, true, true, false, true, None, &[Soy], &[T::Legume]),
    meal!("Unsalted mixed nuts & an orange", Snack, 230, 6, 18, 5, 5, Low, false, true, true, false, None, &[TreeNuts], &[]),
    meal!("Cottage cheese & pineapple", Snack, 180, 14, 18, 380, 1, Low, true, false, false, false, Dairy, &[Dairy], &[T::Sweet]),
    meal!("Boiled egg & cherry tomatoes", Snack, 120, 7, 4, 80, 1, Low, false, true, false, false, Dairy, &[Eggs], &[]),
    meal!("Pumpkin seeds & berries", Snack, 180, 8, 12, 10, 4, Low, true, true, false, true, None, &[], &[]),
    meal!("Banana & soy milk", Snack, 200, 8, 35, 100, 3, Medium, true, true, false, false, None, &[Soy], &[T::Legume, T::AddedSugar, T::Sweet]),

    meal!("Lentil & spinach stew, brown rice", Dinner, 560, 24, 80, 420, 14, Low, true, true, false, true, None, &[], &[T::Grain, T::Legume]),
    meal!("Baked salmon, quinoa & greens", Dinner, 580, 38, 45, 300, 6, Low, true, true, true, false, Fish, &[Fish], &[T::Grain]),
    meal!("Chicken & vegetable traybake, sweet potato", Dinner, 560, 40, 45, 400, 8, Medium, true, true, false, false, Poultry, &[], &[]),
    meal!("Vegetable & bean chilli", Dinner, 520, 22, 70, 480, 16, Low, true, true, false, true, None, &[], &[T::Legume]),
    meal!("Tofu, broccoli & cashew stir-fry, soba", Dinner, 580, 26, 60, 620, 7, Medium, true, true, false, true, None, &[Soy, TreeNuts, Gluten], &[T::Grain, T::Legume]),
    meal!("Wholewheat pasta, tomato, white beans & spinach", Dinner, 560, 22, 85, 420, 12, Medium, true, true, false, true, None, &[Gluten], &[T::Grain, T::Legume]),
    meal!("Grilled fish tacos with cabbage slaw", Dinner, 520, 32, 48, 520, 8, Medium, true, true, true, false, Fish, &[Fish], &[T::Grain]),
    meal!("Chana masala with brown rice", Dinner, 540, 18, 82, 460, 13, Low, true, true, false, true, None, &[], &[T::Grain, T::Legume]),
    meal!("Lean beef & vegetable stir-fry, brown rice", Dinner, 580, 36, 55, 640, 6, Medium, false, true, false, true, RedMeat, &[Soy], &[T::Grain, T::Legume]),
    meal!("Stuffed peppers with quinoa, black beans & cheese", Dinner, 500, 22, 55, 440, 11, Low, false, true, false, true, Dairy, &[Dairy], &[T::Grain, T::Legume]),
    meal!("Prawn & vegetable brown-rice paella", Dinner, 560, 30, 65, 680, 6, Medium, true, true, false, false, Shellfish, &[Shellfish], &[T::Grain]),
    // Low-carb and paleo-friendly dishes (keto: 15 g of carbs or less).
    meal!("Veggie omelette with avocado", Breakfast, 410, 22, 9, 380, 7, Low, false, true, false, true, Dairy, &[Eggs], &[]),
    Meal { pregnancy_avoid: true, ..meal!("Smoked salmon, avocado & spinach plate", Breakfast, 390, 24, 8, 780, 7, Low, true, true, true, false, Fish, &[Fish], &[]) },
    meal!("Sweet potato hash with eggs & greens", Breakfast, 420, 20, 38, 380, 7, Medium, false, true, false, true, Dairy, &[Eggs], &[]),
    meal!("Coconut yoghurt, berries & pumpkin seeds", Breakfast, 310, 8, 20, 40, 6, Low, false, true, false, true, None, &[], &[]),
    meal!("Chia pudding with almond milk & raspberries", Breakfast, 290, 9, 14, 90, 14, Low, true, false, true, true, None, &[TreeNuts], &[]),
    meal!("Grilled chicken, avocado & olive oil salad", Lunch, 470, 38, 10, 420, 8, Low, true, true, false, false, Poultry, &[], &[]),
    meal!("Tuna & avocado lettuce wraps", Lunch, 420, 32, 8, 520, 7, Low, true, true, true, false, Fish, &[Fish], &[]),
    meal!("Egg salad lettuce cups with cucumber", Lunch, 360, 20, 6, 400, 3, Low, false, false, false, true, Dairy, &[Eggs], &[]),
    meal!("Tofu & vegetable coconut curry, cauliflower rice", Lunch, 450, 22, 15, 480, 8, Low, false, true, false, true, None, &[Soy], &[T::Legume]),
    meal!("Celery & almond butter", Snack, 190, 6, 7, 60, 4, Low, true, true, false, false, None, &[TreeNuts], &[]),
    meal!("Cheese & cucumber slices", Snack, 170, 10, 4, 300, 1, Low, false, false, false, false, Dairy, &[Dairy], &[]),
    meal!("Olives & a handful of macadamias", Snack, 210, 3, 5, 420, 3, Low, true, false, false, false, None, &[TreeNuts], &[]),
    meal!("Baked salmon, roasted broccoli & olive oil", Dinner, 520, 38, 10, 300, 6, Low, true, true, true, false, Fish, &[Fish], &[]),
    meal!("Chicken thighs, cauliflower mash & green beans", Dinner, 540, 40, 14, 420, 7, Low, false, true, false, false, Poultry, &[], &[]),
    meal!("Steak, garlic mushrooms & asparagus", Dinner, 560, 42, 9, 380, 5, Low, false, true, false, true, RedMeat, &[], &[]),
    meal!("Prawn & vegetable stir-fry, cauliflower rice", Dinner, 430, 30, 14, 560, 6, Low, true, true, false, false, Shellfish, &[Shellfish], &[]),
    meal!("Tofu, broccoli & sesame stir-fry, cauliflower rice", Dinner, 450, 26, 14, 520, 7, Low, true, true, false, true, None, &[Soy, Sesame], &[T::Legume]),
    meal!("Turkey meatballs, courgetti & tomato sauce", Dinner, 480, 36, 18, 520, 7, Low, true, true, false, true, Poultry, &[Eggs], &[T::Grain]),
];

fn fits_diet(m: &Meal, diet: Diet) -> bool {
    match diet {
        Diet::Everything | Diet::Organic | Diet::IntermittentFasting => true,
        Diet::Vegan => m.animal == Animal::None,
        Diet::Vegetarian => matches!(m.animal, Animal::None | Animal::Dairy),
        Diet::Pescatarian => matches!(m.animal, Animal::None | Animal::Dairy | Animal::Fish | Animal::Shellfish),
        Diet::Halal => m.animal != Animal::Pork,
        Diet::Kosher => !matches!(m.animal, Animal::Pork | Animal::Shellfish) && !m.meat_with_dairy,
        // Keto: very low carb, 15 g or less a meal.
        Diet::Keto => m.carbs <= 15,
        // Paleo: no grains, legumes, dairy or added sugar.
        Diet::Paleo => !m.has(T::Grain) && !m.has(T::Legume) && !m.has(T::AddedSugar) && !m.allergens.iter().any(|a| matches!(a, Dairy | Soy | Peanuts)),
        Diet::DairyFree => !m.allergens.contains(&Dairy),
        Diet::GlutenFree => !m.allergens.contains(&Gluten),
        Diet::SugarFree | Diet::LowSugar => !m.has(T::AddedSugar),
    }
}

fn allowed(m: &Meal, p: &HealthProfile) -> bool {
    let name = m.name.to_lowercase();
    fits_diet(m, p.diet)
        && p.all_diets().iter().all(|&d| fits_diet(m, d))
        && !m.allergens.iter().any(|a| p.all_allergens().contains(a))
        && !p.other_allergy_words().iter().any(|w| name.contains(w.trim_end_matches('s')))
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
    if p.eats(Diet::LowSugar) {
        if m.has(T::Sweet) {
            s -= 10;
        }
        if m.gi == Gi::Low {
            s += 4;
        }
    }
    if p.wants("blood_sugar") && !p.has(Condition::Type2Diabetes) {
        s += match m.gi {
            Gi::Low => 6,
            Gi::Medium => 0,
            Gi::High => -10,
        };
    }
    if p.wants("build_muscle") || p.wants("strong") || p.wants("toned") || p.wants("firmness") {
        s += m.protein as i32 / 4;
    }
    if p.wants("lose") || p.wants("burn_fat") {
        s += (600 - m.kcal.min(600) as i32) / 50;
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
    if (p.has(Condition::Type2Diabetes) || p.has(Condition::Pcos) || p.wants("blood_sugar")) && m.gi == Gi::Low {
        return if m.fibre >= 8 { "Slow-release carbs and plenty of fibre".into() } else { "Slow-release carbs for steadier blood sugar".into() };
    }
    if p.has(Condition::HighCholesterol) && m.sat_fat_low {
        return if m.omega3 { "Low in saturated fat, with omega-3".into() } else { "Low in saturated fat".into() };
    }
    if p.has(Condition::Pregnancy) && m.iron {
        return "Iron and folate for pregnancy".into();
    }
    if p.eats(Diet::Keto) {
        return format!("Low carb: {} g", m.carbs);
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
    pub carbs: u32,
    pub fat: u32,
    pub sodium: u32,
    pub why: String,
}

impl Slot {
    /// Usual time of the meal, in minutes after midnight (for fasting windows).
    pub fn usual_minute(self) -> u32 {
        match self {
            Slot::Breakfast => 8 * 60,
            Slot::Lunch => 12 * 60 + 30,
            Slot::Snack => 15 * 60 + 30,
            Slot::Dinner => 18 * 60 + 30,
        }
    }
}

/// The meals that fit someone's eating window (all four without fasting).
pub fn slots_for(p: &HealthProfile) -> Vec<Slot> {
    let Some(f) = p.fasting.as_ref().filter(|_| p.eats(Diet::IntermittentFasting)) else { return Slot::ALL.to_vec() };
    let v: Vec<Slot> = Slot::ALL.iter().copied().filter(|s| f.can_eat_at(s.usual_minute())).collect();
    if v.is_empty() {
        vec![Slot::Dinner]
    } else {
        v
    }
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
        .map(|m| MealPick { slot, when: slot.label(), name: m.name, kcal: m.kcal, protein: m.protein, carbs: m.carbs, fat: m.fat(), sodium: m.sodium, why: why(m, p) })
        .collect()
}

/// One suggestion per meal of the day (inside the eating window when fasting).
pub fn day_plan(p: &HealthProfile, day: Date) -> Vec<MealPick> {
    slots_for(p).iter().filter_map(|&s| options(p, s, day, 1).into_iter().next()).collect()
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
pub fn targets(p: &HealthProfile, day: Date) -> Vec<Target> {
    let mut v = Vec::new();
    let plan = crate::calories::plan(p, day);
    if plan.kind != "none" {
        let eat = if plan.kind == "lose" {
            let want = p.scenario.as_deref().unwrap_or("balanced");
            plan.scenarios.iter().find(|s| s.key == want).map(|s| s.eat).unwrap_or(plan.calories)
        } else {
            plan.calories
        };
        v.push(Target { label: "Calories", value: thousands(eat) });
    }
    let salt = if p.has(Condition::HighBloodPressure) { "< 1,500 mg" } else { "< 2,300 mg" };
    let kg = p.weight_kg.unwrap_or(70.0).clamp(30.0, 250.0);
    let per_kg = if p.wants("build_muscle") || p.wants("strong") {
        1.6
    } else if p.wants("lose") || p.wants("burn_fat") || p.wants("toned") || p.wants("firmness") {
        1.2
    } else if p.has(Condition::Pregnancy) {
        1.1
    } else {
        1.0
    };
    let protein = ((kg * per_kg / 5.0).round() * 5.0) as u32;
    let mut litres = (kg * 0.030 * 4.0).round() / 4.0;
    if p.has(Condition::Pregnancy) {
        litres += 0.25;
    }
    let litres = litres.clamp(1.5, 3.5);
    let water = if (litres * 2.0).fract() == 0.0 { format!("{litres} L") } else { format!("{litres:.2} L") };
    v.push(Target { label: "Salt", value: salt.into() });
    v.push(Target { label: "Protein", value: format!("~{protein} g") });
    v.push(Target { label: "Water", value: water });
    if p.eats(Diet::Keto) {
        v.push(Target { label: "Carbs", value: "< 50 g".into() });
    }
    if let Some(h) = p.fasting.as_ref().filter(|_| p.eats(Diet::IntermittentFasting)).and_then(|f| f.hours()) {
        v.push(Target { label: "Fast", value: format!("{} h", (h * 10.0).round() / 10.0) });
    }
    v
}

fn thousands(n: u32) -> String {
    if n >= 1000 {
        format!("{},{:03}", n / 1000, n % 1000)
    } else {
        n.to_string()
    }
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
        let d = Date::new(2027, 1, 1).unwrap();
        let t = targets(&alex(), d);
        assert_eq!(t[0].value, "< 1,500 mg");
        assert_eq!(t[1].value, "~70 g");
        assert_eq!(t[2].value, "2.25 L");
        let none = targets(&HealthProfile::default(), d);
        assert_eq!(none[0].value, "< 2,300 mg");
        let full = HealthProfile { age: Some(35), height_cm: Some(165.0), weight_kg: Some(81.6), target_kg: Some(72.6), goals: vec!["build_muscle".into()], ..alex() };
        let t = targets(&full, d);
        assert_eq!(t[0].label, "Calories");
        assert!(t[0].value.contains(','), "{}", t[0].value);
        assert_eq!(t[2].value, "~130 g");
        assert_eq!(water_ml(&alex()), 2250);
    }

    #[test]
    fn keto_paleo_sugar_and_fasting() {
        let d = Date::new(2027, 1, 4).unwrap();
        let keto = HealthProfile { diets: vec![Diet::Keto], ..Default::default() };
        let plan = day_plan(&keto, d);
        assert_eq!(plan.len(), 4);
        assert!(plan.iter().all(|m| m.carbs <= 15), "{plan:?}");
        assert!(plan[0].why.starts_with("Low carb"));
        let paleo = HealthProfile { diets: vec![Diet::Paleo, Diet::DairyFree], ..Default::default() };
        for i in 0..7 {
            for m in day_plan(&paleo, d.add(i)) {
                let meal = MEALS.iter().find(|x| x.name == m.name).unwrap();
                assert!(!meal.has(T::Grain) && !meal.has(T::Legume) && !meal.allergens.contains(&Dairy), "{}", m.name);
            }
        }
        let vegan_keto = HealthProfile { diet: Diet::Vegan, diets: vec![Diet::Keto], ..Default::default() };
        assert!(day_plan(&vegan_keto, d).len() >= 3);
        let fasting = HealthProfile {
            diets: vec![Diet::IntermittentFasting],
            fasting: Some(crate::profile::Fasting { start: "19:00".into(), end: "11:00".into() }),
            ..Default::default()
        };
        let slots: Vec<_> = day_plan(&fasting, d).iter().map(|m| m.slot).collect();
        assert_eq!(slots, vec![Slot::Lunch, Slot::Snack, Slot::Dinner]);
        let t = targets(&fasting, d);
        assert!(t.iter().any(|x| x.label == "Fast" && x.value == "16 h"));
        let sugar = HealthProfile { diets: vec![Diet::SugarFree], ..Default::default() };
        for s in Slot::ALL {
            for m in options(&sugar, s, d, 20) {
                assert!(!MEALS.iter().find(|x| x.name == m.name).unwrap().has(T::AddedSugar));
            }
        }
    }

    #[test]
    fn other_allergies_keep_words_out() {
        let p = HealthProfile { allergies_other: "avocado, milk".into(), ..Default::default() };
        let d = Date::new(2027, 1, 4).unwrap();
        for s in Slot::ALL {
            for m in options(&p, s, d, 30) {
                assert!(!m.name.to_lowercase().contains("avocado"), "{}", m.name);
                assert!(!MEALS.iter().find(|x| x.name == m.name).unwrap().allergens.contains(&Dairy), "{}", m.name);
            }
        }
    }

    #[test]
    fn macros_add_up() {
        for m in MEALS {
            assert!(4 * m.protein + 4 * m.carbs <= m.kcal + 40, "{} has more protein and carbs than calories", m.name);
        }
    }

    #[test]
    fn every_slot_has_enough_choice() {
        for s in Slot::ALL {
            assert!(MEALS.iter().filter(|m| m.slot == s).count() >= 10);
        }
        assert!(library_size() >= 40);
    }
}
