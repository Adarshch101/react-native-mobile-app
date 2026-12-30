-- Seed 50 additional active products across Bags, Home, Kitchen, Everyday, Wellness, and Travel.
-- Also seeds per-color variant stock between 3 and 15 for any newly added variant.
-- Brings total catalog to 83 active products (8 + 25 + 50).
-- Note: Swap any image URL in Admin -> Products if you prefer custom photography.

insert into public.products (
  id, name, category, price, badge, image, description, materials, colors,
  maker, origin, care, dimensions, delivery_summary, returns_summary
)
values
  -- Kitchen (12)
  ('stoneware-dinner-plate', 'Stoneware Dinner Plate', 'Kitchen', 26, 'New',
    'https://images.unsplash.com/photo-1571987530791-58e3e7744d99?auto=format&fit=crop&w=900&q=85',
    'A softly rimmed everyday plate finished in a warm satin glaze that frames simple meals beautifully.',
    'High-fired stoneware, lead-free glaze', array['Chalk', 'Sand', 'Sage'],
    'Kiln & Quiet', 'Lisbon, PT', 'Dishwasher and microwave safe', '27 cm diameter',
    'Ships in 2–4 business days', '30-day unused returns'),

  ('stemless-wine-glasses', 'Stemless Wine Glasses (Set of 2)', 'Kitchen', 34, null,
    'https://images.unsplash.com/photo-1510812431401-41d2bd2722f3?auto=format&fit=crop&w=900&q=85',
    'Thin-rimmed mouth-blown glasses suited equally to natural wine, sparkling water, or citrus spritzes.',
    'Lead-free crystal glass', array['Clear', 'Smoke'],
    'Solstice Glass', 'Bohemia, CZ', 'Hand wash recommended', '420 ml each',
    'Ships in 2–4 business days', '30-day unused returns'),

  ('classic-french-press', 'Glass & Oak French Press', 'Kitchen', 56, 'Bestseller',
    'https://images.unsplash.com/photo-1504711434969-e33886168f5c?auto=format&fit=crop&w=900&q=85',
    'Rich, full-bodied morning coffee brewed cleanly in borosilicate glass with a smooth steel mesh plunger.',
    'Borosilicate glass, stainless steel, oak knob', array['Natural Oak', 'Walnut'],
    'Hearth Table', 'Copenhagen, DK', 'Hand wash wooden lid; glass carafe dishwasher safe', '1 L capacity',
    'Ships in 2–4 business days', '30-day unused returns'),

  ('gooseneck-stovetop-kettle', 'Matte Gooseneck Kettle', 'Kitchen', 68, 'New',
    'https://images.unsplash.com/photo-1594213114663-d94db9b17125?auto=format&fit=crop&w=900&q=85',
    'Precision-pour stovetop kettle balanced for unhurried pour-over coffee and delicate green teas.',
    'Powder-coated stainless steel, walnut handle', array['Matte Black', 'Cream', 'Olive'],
    'Hearth Table', 'Osaka, JP', 'Hand wash with warm soapy water', '900 ml capacity',
    'Ships in 3–5 business days', '30-day unused returns'),

  ('granite-mortar-pestle', 'Granite Mortar & Pestle', 'Kitchen', 48, 'Small batch',
    'https://images.unsplash.com/photo-1445847562439-f251c3799ea5?auto=format&fit=crop&w=900&q=85',
    'Hefty hand-carved stone grinder built to crush whole spices, garlic, and bright herb pastes.',
    'Solid unpolished natural granite', array['Speckled Grey', 'Charcoal'],
    'Foundry Goods', 'Oaxaca, MX', 'Rinse with warm water; air dry', '14 cm diameter',
    'Ships in 3–5 business days', '30-day unused returns'),

  ('amber-spice-jars', 'Amber Glass Spice Jars (Set of 4)', 'Kitchen', 30, null,
    'https://images.unsplash.com/photo-1658833538015-680abf71088d?auto=format&fit=crop&w=900&q=85',
    'UV-filtering apothecary jars with airtight bamboo lids that keep dried herbs aromatic longer.',
    'Recycled amber glass, bamboo lid, silicone seal', array['Amber'],
    'Solstice Glass', 'Portland, OR', 'Hand wash lids; jars dishwasher safe', '120 ml each',
    'Ships in 2–4 business days', '30-day unused returns'),

  ('beechwood-dish-brush', 'Beechwood Dish Brush', 'Kitchen', 14, null,
    'https://images.unsplash.com/photo-1585670146011-87412702758f?auto=format&fit=crop&w=900&q=85',
    'Plastic-free sink staple with natural tampico bristles and an easily replaceable wooden head.',
    'Untreated beechwood, plant tampico bristles', array['Natural'],
    'Quiet Apothecary', 'Stuttgart, DE', 'Rinse and store bristle-side down to dry', '23 cm length',
    'Ships in 2–4 business days', '30-day unused returns'),

  ('clear-glass-pitcher', 'Hand-Blown Table Pitcher', 'Kitchen', 42, null,
    'https://images.unsplash.com/photo-1527499861446-cc219aea45ae?auto=format&fit=crop&w=900&q=85',
    'Generously proportioned pitcher with a drip-free spout for iced tea, citrus water, or weekend brunch.',
    'Recycled soda-lime glass', array['Clear', 'Sea'],
    'Solstice Glass', 'Valencia, ES', 'Hand wash recommended', '1.4 L capacity',
    'Ships in 2–4 business days', '30-day unused returns'),

  ('kyoto-ceramic-teacup', 'Handleless Ceramic Teacup', 'Kitchen', 18, null,
    'https://images.unsplash.com/photo-1663787932150-bd7b6e746775?auto=format&fit=crop&w=900&q=85',
    'Tactile ribbed cup inspired by Japanese yunomi vessels — ideal for matcha, sencha, or warm broth.',
    'Stoneware clay, matte ash glaze', array['Moss', 'Cream', 'Iron'],
    'Kiln & Quiet', 'Kyoto, JP', 'Dishwasher safe', '220 ml capacity',
    'Ships in 2–4 business days', '30-day unused returns'),

  ('olivewood-cooking-spoon', 'Olivewood Cooking Spoon', 'Kitchen', 22, null,
    'https://images.unsplash.com/photo-1518110925495-5fe2fda0442c?auto=format&fit=crop&w=900&q=85',
    'Smooth, hand-sanded stirring spoon that stays gentle on cast iron and enameled cookware.',
    'Sustainably pruned Mediterranean olivewood', array['Natural Grain'],
    'Timber Craft', 'Tuscany, IT', 'Hand wash and oil occasionally', '30 cm length',
    'Ships in 2–4 business days', '30-day unused returns'),

  ('acacia-cheese-board', 'Acacia Paddle Cheese Board', 'Kitchen', 46, 'Bestseller',
    'https://images.unsplash.com/photo-1517093394628-98e3b32e0329?auto=format&fit=crop&w=900&q=85',
    'Slim serving paddle with leather hanging loop ready for charcuterie, figs, and crusty sourdough.',
    'FSC acacia hardwood, leather tie', array['Acacia'],
    'Timber Craft', 'Vermont, US', 'Hand wash; dry flat', '40 x 20 cm',
    'Ships in 2–4 business days', '30-day unused returns'),

  ('ceramic-salt-cellar', 'Lidded Ceramic Salt Cellar', 'Kitchen', 24, null,
    'https://images.unsplash.com/photo-1672349888046-361807de476f?auto=format&fit=crop&w=900&q=85',
    'Countertop pinch pot with a recessed timber lid to keep flaky finishing salt right beside the stove.',
    'Glazed stoneware, oiled oak lid', array['Chalk', 'Sage', 'Rust'],
    'Kiln & Quiet', 'Lisbon, PT', 'Dishwasher safe base; wipe lid', '9 cm diameter',
    'Ships in 2–4 business days', '30-day unused returns'),

  -- Home (11)
  ('stonewashed-linen-duvet', 'Stonewashed Linen Duvet Set', 'Home', 184, 'Bestseller',
    'https://images.unsplash.com/photo-1582224163312-0735047647c6?auto=format&fit=crop&w=900&q=85',
    'Breathable, lived-in Belgian flax bedding that grows noticeably softer with every single wash.',
    '100% European flax linen, coconut buttons', array['Oat', 'Sage', 'Terracotta'],
    'Meadow Mill', 'Vilnius, LT', 'Machine wash cold, line or tumble dry low', 'Queen (229 x 229 cm)',
    'Ships in 3–5 business days', '30-day unused returns'),

  ('turned-ash-stool', 'Turned Ash Accent Stool', 'Home', 148, 'Small batch',
    'https://images.unsplash.com/photo-1552324190-9e86fa095c4a?auto=format&fit=crop&w=900&q=85',
    'Sculptural solid-wood stool that doubles effortlessly as a bedside perch or living room side table.',
    'Solid FSC ash wood, matte hardwax oil', array['Natural Ash', 'Walnut Stain'],
    'Timber Craft', 'Oregon, US', 'Wipe dry; avoid standing moisture', '45 cm tall x 32 cm top',
    'Ships in 4–7 business days', '30-day unused returns'),

  ('handwoven-jute-rug', 'Handwoven Jute Runner Rug', 'Home', 112, null,
    'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=900&q=85',
    'Low-profile braided natural rug designed to ground hallways, kitchens, and reading nooks.',
    'Unbleached natural jute fiber', array['Natural', 'Oat Stripe'],
    'North Loom Co.', 'Jaipur, IN', 'Vacuum gently; spot clean spills promptly', '75 x 240 cm',
    'Ships in 4–7 business days', '30-day unused returns'),

  ('seagrass-laundry-basket', 'Woven Seagrass Laundry Basket', 'Home', 64, null,
    'https://images.unsplash.com/photo-1582735689369-4fe89db7114c?auto=format&fit=crop&w=900&q=85',
    'Airy lidded hamper with sturdy stitched handles that keeps laundry rooms and bedrooms serene.',
    'Handwoven seagrass, cotton liner', array['Natural', 'Two-Tone'],
    'Meadow Mill', 'Hanoi, VN', 'Remove liner to wash cold; wipe basket dry', '40 cm diameter x 54 cm tall',
    'Ships in 3–5 business days', '30-day unused returns'),

  ('minimal-wall-clock', 'Quiet Sweep Wall Clock', 'Home', 58, 'New',
    'https://images.unsplash.com/photo-1520262494112-9fe481d36ec3?auto=format&fit=crop&w=900&q=85',
    'Silent non-ticking quartz movement tucked inside a clean matte aluminum rim for calm spaces.',
    'Brushed aluminum, birch hands, glass face', array['Chalk', 'Charcoal', 'Sage'],
    'Studio Sol', 'Copenhagen, DK', 'Wipe gently with microfiber cloth', '30 cm diameter',
    'Ships in 2–4 business days', '30-day unused returns'),

  ('arched-vanity-mirror', 'Arched Counter Mirror', 'Home', 52, null,
    'https://images.unsplash.com/photo-1636420401372-a11d0391dfe4?auto=format&fit=crop&w=900&q=85',
    'Softly arched freestanding mirror framed in warm brass to brighten entryways and dressers.',
    'Lacquered brass frame, distortion-free glass', array['Brushed Brass', 'Matte Black'],
    'Studio Sol', 'Milan, IT', 'Clean glass with ammonia-free spray', '22 x 32 cm',
    'Ships in 3–5 business days', '30-day unused returns'),

  ('boucle-lumbar-pillow', 'Boucle Lumbar Pillow', 'Home', 48, 'New',
    'https://images.unsplash.com/photo-1522413452208-996ff3f3e740?auto=format&fit=crop&w=900&q=85',
    'Textured woven accent cushion sized to soften reading chairs, benches, and window seats.',
    'Recycled cotton-wool boucle, feather-free insert', array['Ivory', 'Sand', 'Rust'],
    'Meadow Mill', 'Porto, PT', 'Spot clean or dry clean cover', '30 x 55 cm',
    'Ships in 2–4 business days', '30-day unused returns'),

  ('merino-herringbone-blanket', 'Merino Herringbone Blanket', 'Home', 128, 'Small batch',
    'https://images.unsplash.com/photo-1583160247711-2191776b4b91?auto=format&fit=crop&w=900&q=85',
    'Generously sized heirloom blanket woven in timeless herringbone with soft twisted fringe.',
    '100% ethically sourced merino wool', array['Oat', 'Moss', 'Slate'],
    'North Loom Co.', 'Donegal, IE', 'Air between uses; hand wash cold', '140 x 200 cm',
    'Ships in 3–5 business days', '30-day unused returns'),

  ('woven-table-placemat', 'Braided Jute Placemat (Set of 2)', 'Home', 28, null,
    'https://images.unsplash.com/photo-1791432320880-09c8b059857c?auto=format&fit=crop&w=900&q=85',
    'Organic textured table mats that bring warmth to everyday place settings without fussy upkeep.',
    'Natural braided jute and recycled cotton', array['Natural', 'Charcoal Edge'],
    'Meadow Mill', 'Jaipur, IN', 'Shake out crumbs; spot clean damp cloth', '38 cm diameter',
    'Ships in 2–4 business days', '30-day unused returns'),

  ('ceramic-incense-dish', 'Fluted Incense Holder', 'Home', 20, null,
    'https://images.unsplash.com/photo-1541795083-1b160cf4f3d7?auto=format&fit=crop&w=900&q=85',
    'Wide ash-catching ceramic dish fitted with a removable brass insert for stick and cone incense.',
    'Wheel-thrown stoneware, solid brass cup', array['Cream', 'Ink', 'Moss'],
    'Kiln & Quiet', 'Kyoto, JP', 'Empty ash and rinse gently', '12 cm diameter',
    'Ships in 2–4 business days', '30-day unused returns'),

  ('ribbed-water-tumblers', 'Ribbed Water Glasses (Set of 4)', 'Home', 36, 'Bestseller',
    'https://images.unsplash.com/photo-1594058573823-d8edf1ad3380?auto=format&fit=crop&w=900&q=85',
    'Stackable fluted tumblers comfortable in the hand for morning juice, iced matcha, or table water.',
    'Tempered recycled glass', array['Clear', 'Amber', 'Moss'],
    'Solstice Glass', 'Bohemia, CZ', 'Dishwasher safe', '300 ml each',
    'Ships in 2–4 business days', '30-day unused returns'),

  -- Bags & Travel (7)
  ('weekender-duffle-bag', 'Canvas Weekender Duffle', 'Travel', 124, 'Bestseller',
    'https://images.unsplash.com/photo-1511301813671-6283d5fba583?auto=format&fit=crop&w=900&q=85',
    'Carry-on friendly overnighter with wide zip opening, trolley pass-through, and removable strap.',
    'Heavyweight recycled cotton canvas, brass zips', array['Olive', 'Sand', 'Charcoal'],
    'North Loom Co.', 'Portland, OR', 'Spot clean with damp cloth', '50 x 28 x 24 cm',
    'Ships in 2–4 business days', '30-day unused returns'),

  ('quilted-laptop-sleeve', 'Padded Linen Laptop Sleeve', 'Travel', 44, null,
    'https://images.unsplash.com/photo-1649972904349-6e44c42644a7?auto=format&fit=crop&w=900&q=85',
    'Softly cushioned slip case with front notebook pocket that fits up to 14-inch laptops snugly.',
    'Organic canvas exterior, brushed fleece lining', array['Oat', 'Olive', 'Ink'],
    'Atelier Corso', 'Lisbon, PT', 'Spot clean gently', '35 x 25 x 2 cm',
    'Ships in 2–4 business days', '30-day unused returns'),

  ('leather-passport-folio', 'Travel Passport Folio', 'Travel', 48, 'New',
    'https://images.unsplash.com/photo-1549937917-3761227f52f9?auto=format&fit=crop&w=900&q=85',
    'Slim leather organizer keeping passport, boarding pass, pen, and two cards neat through security.',
    'Vegetable-tanned full-grain leather', array['Cognac', 'Espresso', 'Forest'],
    'Harbor Goods', 'Maine, US', 'Buff gently with dry cloth', '14.5 x 10.5 cm',
    'Ships in 2–4 business days', '30-day unused returns'),

  ('compact-rain-umbrella', 'Compact Beechwood Umbrella', 'Travel', 38, null,
    'https://images.unsplash.com/photo-1583764514127-57bae25c0813?auto=format&fit=crop&w=900&q=85',
    'Wind-resistant folding canopy made from recycled bottles paired with a turned hardwood handle.',
    'Recycled RPET canopy, beechwood handle', array['Forest', 'Black', 'Sand'],
    'North Loom Co.', 'London, UK', 'Leave open to dry before folding', '30 cm folded',
    'Ships in 2–4 business days', '30-day unused returns'),

  ('insulated-travel-tumbler', 'Insulated Travel Tumbler', 'Travel', 32, 'Bestseller',
    'https://images.unsplash.com/photo-1629920666764-8f202e0a9597?auto=format&fit=crop&w=900&q=85',
    'Double-wall vacuum tumbler that keeps coffee hot for 6 hours and iced drinks cool all afternoon.',
    '18/8 stainless steel, ceramic inner coating', array['Sage', 'Cream', 'Terracotta'],
    'Solstice Glass', 'Denver, US', 'Hand wash painted exterior', '350 ml capacity',
    'Ships in 2–4 business days', '30-day unused returns'),

  ('bento-lunch-container', 'Steel Bento Lunch Box', 'Travel', 36, null,
    'https://images.unsplash.com/photo-1601937286283-1c4550e05f58?auto=format&fit=crop&w=900&q=85',
    'Leak-resistant stainless container with removable divider and elastic band for tidy desk lunches.',
    'Food-grade stainless steel, silicone seal', array['Brushed Steel', 'Matte Sage'],
    'Hearth Table', 'Osaka, JP', 'Dishwasher safe', '800 ml capacity',
    'Ships in 2–4 business days', '30-day unused returns'),

  ('commuter-travel-mug', 'Ceramic-Lined Commuter Mug', 'Travel', 28, null,
    'https://images.unsplash.com/photo-1517256064527-09c73fc73e38?auto=format&fit=crop&w=900&q=85',
    'No metallic aftertaste — smooth ceramic interior paired with a flip-top splash-resistant lid.',
    'Stainless steel, true-taste ceramic lining', array['Oat', 'Charcoal', 'Clay'],
    'Hearth Table', 'Seattle, US', 'Hand wash recommended', '300 ml capacity',
    'Ships in 2–4 business days', '30-day unused returns'),

  -- Everyday (10)
  ('walnut-pen-stand', 'Walnut Desk Pen Cup', 'Everyday', 26, null,
    'https://images.unsplash.com/photo-1473186505569-9c61870c11f9?auto=format&fit=crop&w=900&q=85',
    'Heavy weighted cylinder milled from solid walnut that keeps pens, scissors, and rulers upright.',
    'FSC American walnut, cork base pad', array['Walnut', 'Oak'],
    'Paper & Pine', 'Oregon, US', 'Dust gently with dry cloth', '8 x 10 cm',
    'Ships in 2–4 business days', '30-day unused returns'),

  ('felt-desk-tray', 'Wool Felt Desk Valet', 'Everyday', 30, null,
    'https://images.unsplash.com/photo-1595849895824-4d9ec8d0876e?auto=format&fit=crop&w=900&q=85',
    'Snaps flat for travel and cradles earbuds, watches, glasses, and loose keys neatly on your desk.',
    'Heavyweight merino wool felt, brass snaps', array['Charcoal', 'Oat', 'Olive'],
    'Paper & Pine', 'Minneapolis, US', 'Spot clean gently', '20 x 20 cm flat',
    'Ships in 2–4 business days', '30-day unused returns'),

  ('modular-desk-organizer', 'Modular Desk Organizer', 'Everyday', 44, 'New',
    'https://images.unsplash.com/photo-1614599092342-f9e59e1e8e2c?auto=format&fit=crop&w=900&q=85',
    'Five tidy compartments designed for sticky notes, fountain pens, charging cords, and pocket tools.',
    'Bamboo plywood, matte water-based lacquer', array['Natural', 'Stone'],
    'Paper & Pine', 'Copenhagen, DK', 'Wipe clean with a dry cloth', '26 x 14 x 9 cm',
    'Ships in 2–4 business days', '30-day unused returns'),

  ('botanical-art-print', 'Botanical Archival Print', 'Everyday', 32, null,
    'https://images.unsplash.com/photo-1543269865-cbf427effbad?auto=format&fit=crop&w=900&q=85',
    'Gallery-grade giclee print on heavyweight cotton rag paper — unframed and ready to hang.',
    '310gsm acid-free cotton rag paper, pigment inks', array['Sage Study', 'Ochre Study'],
    'Paper & Pine', 'Brooklyn, US', 'Frame behind UV glass out of direct sun', '30 x 40 cm',
    'Ships in 3–5 business days', '30-day unused returns'),

  ('merino-knit-scarf', 'Brushed Merino Scarf', 'Everyday', 62, 'Bestseller',
    'https://images.unsplash.com/photo-1520903920243-00d872a2d1c9?auto=format&fit=crop&w=900&q=85',
    'Feather-soft cold-weather wrap with understated length and zero itch against sensitive skin.',
    '100% mulesing-free Australian merino wool', array['Oat', 'Moss', 'Charcoal'],
    'North Loom Co.', 'Edinburgh, UK', 'Hand wash cold, dry flat', '200 x 35 cm',
    'Ships in 2–4 business days', '30-day unused returns'),

  ('low-top-canvas-sneakers', 'Organic Canvas Low-Tops', 'Everyday', 88, 'New',
    'https://images.unsplash.com/photo-1525966222134-fcfa99b8ae77?auto=format&fit=crop&w=900&q=85',
    'Minimalist everyday sneakers stitched from breathable organic canvas atop natural vulcanized rubber.',
    'Organic cotton canvas, natural gum rubber sole', array['Cream', 'Olive', 'Ink'],
    'Atelier Corso', 'Porto, PT', 'Brush dirt dry; air dry after damp walks', 'Unisex sizing',
    'Ships in 3–5 business days', '30-day unworn returns'),

  ('ribbed-lambswool-beanie', 'Ribbed Lambswool Beanie', 'Everyday', 36, null,
    'https://images.unsplash.com/photo-1576871337632-b9aef4c17ab9?auto=format&fit=crop&w=900&q=85',
    'Cozy fisherman-style knit cap that holds its cuff shape season after season.',
    '100% soft Scottish lambswool', array['Forest', 'Terracotta', 'Oat'],
    'North Loom Co.', 'Glasgow, UK', 'Hand wash cold, reshape flat', 'One size fits most',
    'Ships in 2–4 business days', '30-day unused returns'),

  ('brass-key-carabiner', 'Forged Brass Key Loop', 'Everyday', 24, null,
    'https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?auto=format&fit=crop&w=900&q=85',
    'Heavyweight pocket carabiner that clips cleanly onto belt loops or inner tote rings.',
    'Solid drop-forged brass', array['Raw Brass'],
    'Foundry Goods', 'Osaka, JP', 'No care needed; ages with carry', '7.5 cm length',
    'Ships in 2–4 business days', '30-day unused returns'),

  ('slow-living-almanac', 'Slow Living Almanac', 'Everyday', 28, null,
    'https://images.unsplash.com/photo-1544716278-e513176f20b5?auto=format&fit=crop&w=900&q=85',
    'An illustrated hardcover companion of seasonal recipes, home rituals, and thoughtful essays.',
    'Recycled matte stock, sewn linen spine', array['First Edition'],
    'Paper & Pine', 'London, UK', 'Store upright away from humidity', '224 pages, hardcover',
    'Ships in 2–4 business days', '30-day unused returns'),

  ('beeswax-pillar-candle', 'Pure Beeswax Pillar Candle', 'Everyday', 26, 'Small batch',
    'https://images.unsplash.com/photo-1630609079767-c7fd7176fbe8?auto=format&fit=crop&w=900&q=85',
    'Clean-burning honey-scented candle dipped from raw apiary beeswax with an unbleached cotton wick.',
    '100% raw beeswax, cotton braided wick', array['Golden Honey', 'Natural Cream'],
    'Quiet Apothecary', 'Vermont, US', 'Trim wick to 5mm before each burn', '7.5 x 12 cm (~45 hrs)',
    'Ships in 2–4 business days', '30-day unused returns'),

  -- Wellness (10)
  ('shea-hand-cream', 'Botanical Shea Hand Cream', 'Wellness', 22, 'Bestseller',
    'https://images.unsplash.com/photo-1748543668687-624e058c367c?auto=format&fit=crop&w=900&q=85',
    'Fast-absorbing balm in a recyclable aluminum tube enriched with unrefined shea and oat kernel oil.',
    'Shea butter, sweet almond oil, chamomile', array['Hinoki Oat', 'Bergamot Fig'],
    'Quiet Apothecary', 'Vancouver, CA', 'Store cool; recap tightly', '75 ml tube',
    'Ships in 2–4 business days', '30-day unopened returns'),

  ('tinted-botanical-balm', 'Botanical Lip Balm', 'Wellness', 12, null,
    'https://images.unsplash.com/photo-1586495777744-4413f21062fa?auto=format&fit=crop&w=900&q=85',
    'Nourishing pocket salve blended with jojoba, sea buckthorn, and a whisper of natural beeswax.',
    'Jojoba oil, cocoa butter, beeswax, vitamin E', array['Clear', 'Soft Fig', 'Rosewood'],
    'Quiet Apothecary', 'Big Sur, US', 'Keep out of direct heat', '10 g tin',
    'Ships in 2–4 business days', '30-day unopened returns'),

  ('wide-tooth-wood-comb', 'Wide-Tooth Sandalwood Comb', 'Wellness', 18, null,
    'https://images.unsplash.com/photo-1634082983637-c1382c567945?auto=format&fit=crop&w=900&q=85',
    'Static-free carved wooden comb that glides through damp or dry hair gently without snagging.',
    'Hand-carved natural sandalwood', array['Natural Wood'],
    'Quiet Apothecary', 'Jaipur, IN', 'Wipe dry; avoid soaking in water', '16 x 5.5 cm',
    'Ships in 2–4 business days', '30-day unused returns'),

  ('dry-body-bath-brush', 'Dry Bristle Bath Brush', 'Wellness', 24, null,
    'https://images.unsplash.com/photo-1620626011761-996317b8d101?auto=format&fit=crop&w=900&q=85',
    'Long-handled exfoliating brush with firm natural boar-free agave bristles and hanging cord.',
    'Oiled beechwood, plant sisal bristles', array['Natural'],
    'Quiet Apothecary', 'Stuttgart, DE', 'Hang to dry after rinsing', '38 cm length',
    'Ships in 2–4 business days', '30-day unused returns'),

  ('mulberry-silk-eye-mask', 'Weighted Silk Sleep Mask', 'Wellness', 34, 'New',
    'https://images.unsplash.com/photo-1631310709791-1b3701c7a335?auto=format&fit=crop&w=900&q=85',
    'Light-blocking breathable eye mask with a gentle flaxseed fill designed for deep, restful sleep.',
    'Mulberry silk cover, organic cotton lining', array['Sage', 'Oat', 'Charcoal'],
    'Meadow Mill', 'Lyon, FR', 'Hand wash outer cover cool', '21 x 10 cm',
    'Ships in 2–4 business days', '30-day unused returns'),

  ('chamomile-herbal-tea', 'Evening Chamomile Herbal Tea', 'Wellness', 19, null,
    'https://images.unsplash.com/photo-1514733670139-4d87a1941d55?auto=format&fit=crop&w=900&q=85',
    'Whole-blossom caffeine-free blend with lemon balm, linden leaf, and soft orchard apple notes.',
    'Organic whole chamomile, lemon balm, linden', array['Calm Blend', 'Mint Ginger'],
    'Hearth Table', 'Oregon, US', 'Store airtight away from sunlight', '80 g caddy (~35 cups)',
    'Ships in 2–4 business days', '30-day unopened returns'),

  ('hinoki-linen-room-spray', 'Hinoki & Cedar Room Spray', 'Wellness', 30, 'Small batch',
    'https://images.unsplash.com/photo-1556579573-1629c871d914?auto=format&fit=crop&w=900&q=85',
    'Light botanical mist that refreshes pillows, entryways, and heavy curtains without synthetic haze.',
    'Distilled hydrosol, hinoki & cedar essential oils', array['Hinoki Cedar', 'Neroli Sage'],
    'Quiet Apothecary', 'Brooklyn, US', 'Shake gently; mist 20 cm from linens', '100 ml amber glass',
    'Ships in 2–4 business days', '30-day unopened returns'),

  ('kaolin-clay-face-mask', 'Pink Kaolin Clay Mask', 'Wellness', 26, null,
    'https://images.unsplash.com/photo-1626783416763-67a92e5e7266?auto=format&fit=crop&w=900&q=85',
    'Gentle dry-powder mineral mask you mix fresh with water or honey to calm and brighten skin.',
    'French pink kaolin clay, colloidal oat, rosehip', array['Pink Clay', 'Green Matcha'],
    'Quiet Apothecary', 'Provence, FR', 'Keep lid tightly sealed and dry', '60 g glass jar',
    'Ships in 2–4 business days', '30-day unopened returns'),

  ('cork-natural-yoga-mat', 'Cork & Rubber Yoga Mat', 'Wellness', 84, 'Bestseller',
    'https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?auto=format&fit=crop&w=900&q=85',
    'Naturally antimicrobial cork surface that gains extra grip the warmer your practice gets.',
    'Portuguese natural cork, FSC tree rubber base', array['Natural Cork'],
    'North Loom Co.', 'Algarve, PT', 'Wipe with damp cloth; roll cork-side out', '183 x 66 cm, 4mm',
    'Ships in 3–5 business days', '30-day unused returns'),

  ('waffle-cotton-bathrobe', 'Organic Waffle Bathrobe', 'Wellness', 96, 'New',
    'https://images.unsplash.com/photo-1616394584738-fc6e612e71b9?auto=format&fit=crop&w=900&q=85',
    'Spa-weight breathable cotton robe with deep patch pockets and relaxed kimono-inspired sleeves.',
    '100% GOTS organic Turkish cotton', array['Chalk', 'Stone', 'Sage'],
    'Meadow Mill', 'Denizli, TR', 'Machine wash warm, tumble dry low', 'S/M · L/XL',
    'Ships in 3–5 business days', '30-day unused returns')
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
