-- Seed 25 additional active products across Bags, Home, Kitchen, Everyday, and Wellness.
-- Also seeds per-color variant stock between 3 and 15 for any variant missing stock info.
-- Note: Swap any image URL in Admin -> Products if you prefer custom photography.

insert into public.products (
  id, name, category, price, badge, image, description, materials, colors,
  maker, origin, care, dimensions, delivery_summary, returns_summary
)
values
  ('trailhead-backpack', 'Trailhead Canvas Backpack', 'Bags', 92, 'New',
    'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=900&q=85',
    'A roomy everyday pack built for commutes, library afternoons, and spontaneous weekend trains.',
    'Waxed recycled canvas, padded straps', array['Olive', 'Charcoal', 'Sand'],
    'North Loom Co.', 'Portland, OR', 'Spot clean with cool water and mild soap', '44 x 30 x 14 cm',
    'Ships in 2–4 business days', '30-day unused returns'),

  ('nomad-crossbody', 'Nomad Everyday Crossbody', 'Bags', 68, 'Bestseller',
    'https://images.unsplash.com/photo-1605733513597-a8f8341084e6?auto=format&fit=crop&w=900&q=85',
    'Compact, lightweight, and organized with two easy-access pockets for phone, keys, and passport.',
    'Vegetable-tanned leather trim, organic cotton lining', array['Cognac', 'Black', 'Sage'],
    'Atelier Corso', 'Lisbon, PT', 'Wipe dry with a soft cotton cloth', '23 x 17 x 7 cm',
    'Ships in 2–4 business days', '30-day unused returns'),

  ('slim-card-wallet', 'Slim Stitched Card Wallet', 'Bags', 42, null,
    'https://images.unsplash.com/photo-1473188588951-666fce8e7c68?auto=format&fit=crop&w=900&q=85',
    'A pocket-friendly card holder that softens gracefully with years of daily carry.',
    'Full-grain vegetable-tanned leather, waxed linen thread', array['Saddle', 'Espresso', 'Forest'],
    'Harbor Goods', 'Maine, US', 'Condition sparingly once a year', '10.5 x 7.5 x 0.8 cm',
    'Ships in 2–4 business days', '30-day unused returns'),

  ('tall-stoneware-vase', 'Tall Stoneware Vase', 'Home', 54, 'Small batch',
    'https://images.unsplash.com/photo-1671177599574-37f0ac3be0c8?auto=format&fit=crop&w=900&q=85',
    'A sculptural matte vessel proportioned for dried stems, market branches, or standing solo.',
    'Wheel-thrown stoneware, waterproof interior glaze', array['Chalk', 'Putty', 'Slate'],
    'Kiln & Quiet', 'Kyoto, JP', 'Hand wash with warm soapy water', '24 cm tall x 11 cm diameter',
    'Ships in 3–5 business days', '30-day unused returns'),

  ('warm-glow-lamp', 'Warm Glow Table Lamp', 'Home', 118, 'New',
    'https://images.unsplash.com/photo-1507473885765-e6ed057f782c?auto=format&fit=crop&w=900&q=85',
    'Soft, diffused evening light perched on a quiet matte metal base for desks and nightstands.',
    'Powder-coated steel, linen shade, braided cloth cord', array['Cream', 'Sage', 'Charcoal'],
    'Studio Sol', 'Copenhagen, DK', 'Dust shade gently with a dry brush', '36 cm tall x 22 cm wide',
    'Ships in 3–5 business days', '30-day unused returns'),

  ('cloud-linen-cushion', 'Cloud Linen Cushion', 'Home', 46, null,
    'https://images.unsplash.com/photo-1584100936595-c0654b55a2e2?auto=format&fit=crop&w=900&q=85',
    'Relaxed stonewashed linen with a plump recycled down-alternative insert for effortless lounging.',
    '100% European flax linen, recycled polyester fill', array['Oat', 'Terracotta', 'Moss'],
    'Meadow Mill', 'Vilnius, LT', 'Machine wash cover cold, line dry', '50 x 50 cm',
    'Ships in 2–4 business days', '30-day unused returns'),

  ('speckled-planter-pot', 'Speckled Planter & Saucer', 'Home', 34, null,
    'https://images.unsplash.com/photo-1548606704-a0d13ff18241?auto=format&fit=crop&w=900&q=85',
    'Breathable stoneware planter with built-in drainage hole and matching drip saucer.',
    'Speckled stoneware clay, raw satin glaze', array['Bone', 'Clay', 'Olive'],
    'Kiln & Quiet', 'Oaxaca, MX', 'Rinse gently with warm water', '15 cm diameter x 14 cm tall',
    'Ships in 2–4 business days', '30-day unused returns'),

  ('oak-serving-tray', 'Solid Oak Serving Tray', 'Home', 58, 'Small batch',
    'https://images.unsplash.com/photo-1683260041390-e13c859f4b7b?auto=format&fit=crop&w=900&q=85',
    'Clean-lined hardwood tray equally at home carrying morning coffee or anchoring tabletop candles.',
    'FSC-certified white oak, food-safe beeswax oil', array['Natural Oak', 'Smoked Oak'],
    'Timber Craft', 'Vermont, US', 'Wipe clean with a damp cloth; do not soak', '42 x 28 x 3 cm',
    'Ships in 3–5 business days', '30-day unused returns'),

  ('brass-taper-holder', 'Brass Taper Holder', 'Home', 32, null,
    'https://images.unsplash.com/photo-1550299927-b70a391c8a2a?auto=format&fit=crop&w=900&q=85',
    'Solid turned brass candle holder with a warm brushed finish that patinates naturally over time.',
    'Unlacquered solid recycled brass', array['Brushed Brass', 'Aged Bronze'],
    'Foundry Goods', 'Jaipur, IN', 'Remove wax gently after cooling; buff if desired', '9 cm base x 6 cm tall',
    'Ships in 2–4 business days', '30-day unused returns'),

  ('cast-iron-teapot', 'Cast Iron Teapot', 'Kitchen', 78, 'Bestseller',
    'https://images.unsplash.com/photo-1576092768241-dec231879fc3?auto=format&fit=crop&w=900&q=85',
    'Retains gentle heat for slow second pours and includes a fine stainless steel loose-leaf infuser.',
    'Enamel-lined cast iron, stainless steel infuser', array['Ink', 'Forest', 'Rust'],
    'Izu Foundry', 'Morioka, JP', 'Hand rinse with warm water; dry thoroughly', '850 ml capacity',
    'Ships in 3–5 business days', '30-day unused returns'),

  ('speckled-ceramic-mug', 'Speckled Ceramic Mug', 'Kitchen', 22, 'Bestseller',
    'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?auto=format&fit=crop&w=900&q=85',
    'An easy-to-cradle morning mug with subtle kiln speckles and a softly tapered lip.',
    'Hand-glazed stoneware, lead-free finish', array['Oat', 'Sage', 'Terracotta'],
    'Kiln & Quiet', 'Portugal, PT', 'Dishwasher and microwave safe', '350 ml capacity',
    'Ships in 2–4 business days', '30-day unused returns'),

  ('stoneware-salad-bowl', 'Stoneware Serving Bowl', 'Kitchen', 44, null,
    'https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=900&q=85',
    'Generous low-profile bowl sized for shared salads, warm grain bowls, or countertop fruit.',
    'High-fired stoneware, satin matte glaze', array['Chalk', 'Moss', 'Sand'],
    'Kiln & Quiet', 'Lisbon, PT', 'Dishwasher safe', '26 cm diameter x 8 cm tall',
    'Ships in 2–4 business days', '30-day unused returns'),

  ('walnut-cutting-board', 'Walnut Prep Board', 'Kitchen', 62, 'Small batch',
    'https://images.unsplash.com/photo-1589985270826-4b7bb135bc9d?auto=format&fit=crop&w=900&q=85',
    'Enduring hardwood board with eased edges for everyday chopping and effortless cheese service.',
    'American black walnut, mineral oil finish', array['Walnut', 'Maple'],
    'Timber Craft', 'Oregon, US', 'Hand wash only; oil periodically', '38 x 25 x 2.5 cm',
    'Ships in 3–5 business days', '30-day unused returns'),

  ('morning-pour-over-set', 'Slow Morning Pour-Over Set', 'Kitchen', 74, 'New',
    'https://images.unsplash.com/photo-1541167760496-1628856ab772?auto=format&fit=crop&w=900&q=85',
    'Ceramic cone dripper paired with a heat-safe glass server for clean, balanced morning coffee.',
    'Stoneware dripper, borosilicate glass server', array['Cream', 'Slate', 'Sage'],
    'Hearth Table', 'Kyoto, JP', 'Dishwasher safe top rack', '600 ml server',
    'Ships in 2–4 business days', '30-day unused returns'),

  ('washed-linen-napkins', 'Washed Linen Napkins (Set of 4)', 'Kitchen', 36, null,
    'https://images.unsplash.com/photo-1705290304455-35ffb433f560?auto=format&fit=crop&w=900&q=85',
    'Soft, mitered cloth napkins that skip ironing and dress up weeknight dinners in seconds.',
    '100% pre-washed flax linen', array['Natural', 'Olive', 'Clay'],
    'Meadow Mill', 'Vilnius, LT', 'Machine wash warm, tumble dry low', '45 x 45 cm each',
    'Ships in 2–4 business days', '30-day unused returns'),

  ('fluted-glass-carafe', 'Fluted Glass Carafe', 'Kitchen', 38, null,
    'https://images.unsplash.com/photo-1551658827-3450f12257cf?auto=format&fit=crop&w=900&q=85',
    'Mouth-blown ribbed bedside or table carafe that catches afternoon light beautifully.',
    'Lead-free borosilicate glass', array['Clear', 'Smoke', 'Amber'],
    'Solstice Glass', 'Bohemia, CZ', 'Hand wash recommended', '1 L capacity',
    'Ships in 2–4 business days', '30-day unused returns'),

  ('hearth-linen-apron', 'Hearth Linen Apron', 'Kitchen', 52, null,
    'https://images.unsplash.com/photo-1611774759371-8e68d29c1344?auto=format&fit=crop&w=900&q=85',
    'Cross-back linen apron designed to stay comfortable across long Sunday bakes with zero neck pull.',
    'Heavyweight washed European linen', array['Oat', 'Moss', 'Charcoal'],
    'Meadow Mill', 'Porto, PT', 'Machine wash cold, hang dry', 'One size (88 cm length)',
    'Ships in 2–4 business days', '30-day unused returns'),

  ('field-notes-notebook', 'Hardcover Field Notebook', 'Everyday', 18, 'Bestseller',
    'https://images.unsplash.com/photo-1517842645767-c639042777db?auto=format&fit=crop&w=900&q=85',
    'Lay-flat dot-grid pages bound in tactile bookcloth for sketches, meeting notes, and travel logs.',
    'FSC-certified 100gsm recycled paper, cloth cover', array['Forest', 'Terracotta', 'Cream'],
    'Paper & Pine', 'Minneapolis, US', 'Keep away from moisture', 'A5 (14.8 x 21 cm), 192 pages',
    'Ships in 2–4 business days', '30-day unused returns'),

  ('solid-brass-pen', 'Solid Brass Roller Pen', 'Everyday', 34, null,
    'https://images.unsplash.com/photo-1583485088034-697b5bc54ccd?auto=format&fit=crop&w=900&q=85',
    'Balanced everyday pen machined from solid brass that accepts standard replaceable ink refills.',
    'Machined raw brass, smooth 0.5mm black ink', array['Raw Brass', 'Matte Black'],
    'Paper & Pine', 'Osaka, JP', 'Buff lightly or embrace natural patina', '13.5 cm length',
    'Ships in 2–4 business days', '30-day unused returns'),

  ('solstice-sun-shades', 'Solstice Acetate Sunglasses', 'Everyday', 64, 'New',
    'https://images.unsplash.com/photo-1610136649349-0f646f318053?auto=format&fit=crop&w=900&q=85',
    'Timeless rounded frames crafted from bio-acetate with full UV400 protection and microfiber pouch.',
    'Plant-based cellulose acetate, CR-39 UV400 lenses', array['Tortoise', 'Olive', 'Black'],
    'Solstice Optics', 'Milan, IT', 'Clean lenses with microfiber cloth', '50-21-145 mm',
    'Ships in 2–4 business days', '30-day unused returns'),

  ('cork-slate-coasters', 'Cork & Slate Coasters (Set of 4)', 'Everyday', 24, null,
    'https://images.unsplash.com/photo-1511285560929-80b456fea0bc?auto=format&fit=crop&w=900&q=85',
    'Natural heat- and condensation-resistant coasters that protect wooden tables quietly.',
    'Portuguese natural cork, honed matte slate', array['Slate', 'Natural Cork'],
    'Timber Craft', 'Algarve, PT', 'Wipe clean with a damp cloth', '10 x 10 cm each',
    'Ships in 2–4 business days', '30-day unused returns'),

  ('botanical-bar-soap', 'Botanical Olive Bar Soap', 'Wellness', 16, null,
    'https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?auto=format&fit=crop&w=900&q=85',
    'Cold-processed gentle bar soap with olive oil, kaolin clay, and soft herbal essential oils.',
    'Saponified olive & coconut oils, natural clay', array['Hinoki & Clay', 'Oat & Fig', 'Citrus Sage'],
    'Quiet Apothecary', 'Vancouver, CA', 'Keep dry between uses on a slatted dish', '140 g bar',
    'Ships in 2–4 business days', '30-day unopened returns'),

  ('waffle-bath-towel', 'Organic Waffle Bath Towel', 'Wellness', 48, 'Bestseller',
    'https://images.unsplash.com/photo-1616683693504-3ea7e9ad6fec?auto=format&fit=crop&w=900&q=85',
    'Airy honeycomb weave that absorbs quickly, dries fast on a hook, and packs light.',
    '100% GOTS organic Turkish cotton', array['Chalk', 'Sage', 'Stone'],
    'Meadow Mill', 'Denizli, TR', 'Machine wash warm, skip fabric softener', '70 x 140 cm',
    'Ships in 2–4 business days', '30-day unused returns'),

  ('cedarwood-reed-diffuser', 'Cedarwood Reed Diffuser', 'Wellness', 40, null,
    'https://images.unsplash.com/photo-1608571423902-eed4a5ad8108?auto=format&fit=crop&w=900&q=85',
    'Flameless home scent blending dry cedarwood, bergamot peel, and fresh vetiver for up to 4 months.',
    'Plant-derived carrier oil, rattan reeds, amber glass', array['Cedar & Vetiver', 'Fig Leaf', 'Rain & Moss'],
    'Quiet Apothecary', 'Brooklyn, US', 'Flip reeds every 1–2 weeks to refresh', '180 ml vessel',
    'Ships in 2–4 business days', '30-day unopened returns'),

  ('eucalyptus-bath-soak', 'Eucalyptus Mineral Bath Soak', 'Wellness', 28, 'Small batch',
    'https://images.unsplash.com/photo-1636333885549-86304699925f?auto=format&fit=crop&w=900&q=85',
    'Fine mineral sea salt infused with crushed eucalyptus leaf and soothing magnesium flakes.',
    'Pacific sea salt, magnesium flakes, eucalyptus oil', array['Eucalyptus', 'Lavender Cedar'],
    'Quiet Apothecary', 'Big Sur, US', 'Store sealed in a cool dry place', '450 g glass jar',
    'Ships in 2–4 business days', '30-day unopened returns')
on conflict (id) do nothing;

-- Ensure variants exist and seed stock between 3 and 15 for any newly added variant.
insert into public.product_variants (product_id, color)
select p.id, variant.color
from public.products p
cross join lateral unnest(
  case when cardinality(p.colors) = 0 then array['Default']::text[] else p.colors end
) as variant(color)
where p.active
on conflict (product_id, color) do nothing;

update public.product_variants v
set
  stock_quantity = 3 + floor(random() * 13)::integer,
  updated_at = now()
from public.products p
where p.id = v.product_id
  and p.active
  and v.active
  and v.stock_quantity is null;
