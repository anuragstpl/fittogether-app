-- The first health tips (from the feedback document). Shown as "Did you know?" and the tip.
-- Add, edit, unpublish or remove them on the admin page.
insert into public.health_tips (body, topics, goals, diets, resource_category, resource_label, published, sort) values
  ('Eating more fiber can help stabilize your blood sugar and reduce blood sugar spikes after meals.', '{blood_sugar,nutrition}', '{blood_sugar}', '{}', null, null, true, 0),
  ('Sugar-free, calorie-free electrolytes can help maintain hydration during intermittent fasting.', '{intermittent_fasting,hydration}', '{}', '{intermittent_fasting}', 'hydration', 'View our recommended electrolytes', true, 1),
  ('Apple cider vinegar may help reduce blood sugar spikes after meals in some people.', '{blood_sugar,nutrition}', '{blood_sugar}', '{}', null, null, true, 2),
  ('Building muscle can improve insulin sensitivity and help regulate blood sugar.', '{muscle_building,blood_sugar}', '{build_muscle,blood_sugar,strong}', '{}', null, null, true, 3),
  ('Getting 7–9 hours of quality sleep can support healthy fat loss, appetite regulation and metabolism.', '{sleep,weight_loss,metabolism}', '{}', '{}', null, null, true, 4),
  ('Bone broth can be a gentle option for breaking a fast.', '{intermittent_fasting,nutrition}', '{}', '{intermittent_fasting}', null, null, true, 5),
  ('Certain probiotics can help support digestion and gut health.', '{gut_health}', '{}', '{}', 'gut_health', 'See gut health products we recommend', true, 6),
  ('Walking for 10–15 minutes after eating can help reduce blood sugar spikes.', '{blood_sugar,fat_burning}', '{blood_sugar}', '{}', null, null, true, 7),
  ('Eating enough protein helps preserve muscle while losing weight.', '{weight_loss,nutrition,muscle_building}', '{lose,burn_fat}', '{}', 'protein', 'View our recommended protein', true, 8),
  ('Eating protein and fiber can help you feel fuller for longer.', '{nutrition,weight_loss}', '{lose,burn_fat}', '{}', null, null, true, 9),
  ('Eating vegetables and protein before carbohydrates may help reduce blood sugar spikes.', '{blood_sugar,nutrition}', '{blood_sugar}', '{}', null, null, true, 10),
  ('Strength training can help preserve muscle during weight loss.', '{muscle_building,weight_loss,fat_burning}', '{lose,burn_fat,toned}', '{}', null, null, true, 11),
  ('Dehydration can contribute to fatigue and reduced workout performance.', '{hydration,recovery}', '{}', '{}', 'hydration', 'See hydration products we recommend', true, 12),
  ('Daily weight fluctuations are often caused by water retention rather than fat gain.', '{weight_loss}', '{lose}', '{}', null, null, true, 13),
  ('Rest days allow your muscles to recover and rebuild.', '{recovery,muscle_building}', '{build_muscle,strong,toned}', '{}', null, null, true, 14),
  ('Your weekly weight trend is more meaningful than a single day''s weight.', '{weight_loss}', '{lose}', '{}', null, null, true, 15),
  ('Chronic stress can affect your appetite, sleep and blood sugar regulation.', '{blood_sugar,sleep,metabolism}', '{}', '{}', null, null, true, 16),
  ('Movement throughout the day contributes to your calorie expenditure, even when you''re not working out.', '{metabolism,weight_loss,fat_burning}', '{move,lose}', '{}', null, null, true, 17),
  ('Consistent, sustainable habits are more effective for long-term weight management than extreme short-term diets.', '{weight_loss,metabolism}', '{lose}', '{}', null, null, true, 18)
on conflict do nothing;
