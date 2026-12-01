export const GROCERY_UNITS = [
  'kg',
  'g',
  'L',
  'ml',
  'pkt',
  'pcs',
  'bottle',
  'tin',
  'dozen',
  'box',
  'cylinder',
  'roll',
] as const;

export type GroceryUnit = (typeof GROCERY_UNITS)[number];

export type GroceryCatalogCategory =
  | 'Oils & Ghee'
  | 'Grains & Pulses'
  | 'Spices & Masalas'
  | 'Dry Fruits & Sweets'
  | 'Vegetables & Fruits'
  | 'Dairy & Beverages'
  | 'Disposables & Utility'
  | 'Pooja & Samagri';

export const GROCERY_CATALOG_CATEGORIES: GroceryCatalogCategory[] = [
  'Oils & Ghee',
  'Grains & Pulses',
  'Spices & Masalas',
  'Dry Fruits & Sweets',
  'Vegetables & Fruits',
  'Dairy & Beverages',
  'Disposables & Utility',
  'Pooja & Samagri',
];

export interface GroceryCatalogItem {
  key: string;
  name: string;
  nameHi: string;
  category: GroceryCatalogCategory;
  defaultQty: number;
  defaultUnit: GroceryUnit;
}

/**
 * Default wedding catering, kirana, vegetable, dairy, disposable & samagri items.
 * Includes the full standard Hindi/English halwai & household list plus common additions.
 */
export const DEFAULT_GROCERY_ITEMS: GroceryCatalogItem[] = [
  // Oils & Ghee
  { key: 'refine', name: 'Refined Oil (Refine)', nameHi: 'रिफाइन', category: 'Oils & Ghee', defaultQty: 15, defaultUnit: 'L' },
  { key: 'dalda', name: 'Dalda / Vanaspati', nameHi: 'डालडा', category: 'Oils & Ghee', defaultQty: 15, defaultUnit: 'kg' },
  { key: 'mustard_oil', name: 'Mustard Oil', nameHi: 'सरसों तेल', category: 'Oils & Ghee', defaultQty: 15, defaultUnit: 'L' },
  { key: 'ghee', name: 'Ghee', nameHi: 'घी', category: 'Oils & Ghee', defaultQty: 5, defaultUnit: 'kg' },
  { key: 'amul_butter', name: 'Amul Butter', nameHi: 'अमूल बटर', category: 'Oils & Ghee', defaultQty: 2, defaultUnit: 'kg' },

  // Grains & Pulses
  { key: 'wheat_flour', name: 'Wheat Flour', nameHi: 'आटा', category: 'Grains & Pulses', defaultQty: 25, defaultUnit: 'kg' },
  { key: 'refined_flour', name: 'Refined Flour (Maida)', nameHi: 'मैदा', category: 'Grains & Pulses', defaultQty: 10, defaultUnit: 'kg' },
  { key: 'gram_flour', name: 'Gram Flour (Besan)', nameHi: 'चना बेसन', category: 'Grains & Pulses', defaultQty: 10, defaultUnit: 'kg' },
  { key: 'india_gate_rice', name: 'India Gate Rice', nameHi: 'चावल इंडियागेट', category: 'Grains & Pulses', defaultQty: 25, defaultUnit: 'kg' },
  { key: 'basmati_rice', name: 'Basmati Rice', nameHi: 'बासमती चावल', category: 'Grains & Pulses', defaultQty: 25, defaultUnit: 'kg' },
  { key: 'chana_dal', name: 'Chana Dal', nameHi: 'चना दाल', category: 'Grains & Pulses', defaultQty: 5, defaultUnit: 'kg' },
  { key: 'urad_dal', name: 'Urad Dal', nameHi: 'उड़द दाल', category: 'Grains & Pulses', defaultQty: 5, defaultUnit: 'kg' },
  { key: 'arhar_dal', name: 'Arhar / Toor Dal', nameHi: 'रहड़ दाल', category: 'Grains & Pulses', defaultQty: 5, defaultUnit: 'kg' },
  { key: 'moong_dal', name: 'Moong Dal', nameHi: 'मूंग दाल', category: 'Grains & Pulses', defaultQty: 5, defaultUnit: 'kg' },
  { key: 'masoor_dal', name: 'Masoor Dal', nameHi: 'मसूर दाल', category: 'Grains & Pulses', defaultQty: 5, defaultUnit: 'kg' },
  { key: 'white_peas', name: 'White Peas', nameHi: 'मटर (सफेद)', category: 'Grains & Pulses', defaultQty: 5, defaultUnit: 'kg' },
  { key: 'semolina', name: 'Semolina (Suji)', nameHi: 'सूजी', category: 'Grains & Pulses', defaultQty: 5, defaultUnit: 'kg' },
  { key: 'arrowroot', name: 'Arrowroot', nameHi: 'अरारोट', category: 'Grains & Pulses', defaultQty: 2, defaultUnit: 'kg' },
  { key: 'papad', name: 'Papad', nameHi: 'पापड़', category: 'Grains & Pulses', defaultQty: 5, defaultUnit: 'pkt' },
  { key: 'poha', name: 'Flattened Rice (Poha)', nameHi: 'चूड़ा / पोहा', category: 'Grains & Pulses', defaultQty: 5, defaultUnit: 'kg' },
  { key: 'rajma', name: 'Rajma', nameHi: 'राजमा', category: 'Grains & Pulses', defaultQty: 2, defaultUnit: 'kg' },
  { key: 'kabuli_chana', name: 'Kabuli Chana (Chickpeas)', nameHi: 'काबुली चना', category: 'Grains & Pulses', defaultQty: 5, defaultUnit: 'kg' },

  // Dry Fruits & Sweets / Baking
  { key: 'sugar', name: 'Sugar', nameHi: 'चीनी', category: 'Dry Fruits & Sweets', defaultQty: 25, defaultUnit: 'kg' },
  { key: 'sweet_item', name: 'Sweet Item / Mitha', nameHi: 'मीठा', category: 'Dry Fruits & Sweets', defaultQty: 2, defaultUnit: 'kg' },
  { key: 'jaggery', name: 'Jaggery (Gud)', nameHi: 'गुड़', category: 'Dry Fruits & Sweets', defaultQty: 2, defaultUnit: 'kg' },
  { key: 'raisins', name: 'Raisins', nameHi: 'किसमिश', category: 'Dry Fruits & Sweets', defaultQty: 1, defaultUnit: 'kg' },
  { key: 'desiccated_coconut', name: 'Desiccated Coconut', nameHi: 'गरी बुरादा', category: 'Dry Fruits & Sweets', defaultQty: 2, defaultUnit: 'kg' },
  { key: 'champai_colour', name: 'Champai Colour (Food Colour)', nameHi: 'चमपई रंग', category: 'Dry Fruits & Sweets', defaultQty: 2, defaultUnit: 'pkt' },
  { key: 'hydro', name: 'Hydro (Food Grade)', nameHi: 'हाइज्रो', category: 'Dry Fruits & Sweets', defaultQty: 1, defaultUnit: 'pkt' },
  { key: 'baking_soda', name: 'Baking Soda', nameHi: 'मीठा सोडा', category: 'Dry Fruits & Sweets', defaultQty: 250, defaultUnit: 'g' },
  { key: 'baking_powder', name: 'Baking Powder', nameHi: 'बेसिंग पाउडर', category: 'Dry Fruits & Sweets', defaultQty: 250, defaultUnit: 'g' },
  { key: 'cucumber_seeds', name: 'Cucumber Seeds', nameHi: 'खीरा बीया', category: 'Dry Fruits & Sweets', defaultQty: 250, defaultUnit: 'g' },
  { key: 'melon_seeds', name: 'Melon Seeds (Magaj)', nameHi: 'मगज', category: 'Dry Fruits & Sweets', defaultQty: 500, defaultUnit: 'g' },
  { key: 'cardamom_seeds', name: 'Cardamom Seeds', nameHi: 'केदाम दानर', category: 'Dry Fruits & Sweets', defaultQty: 250, defaultUnit: 'g' },
  { key: 'cashews', name: 'Cashews', nameHi: 'काजू', category: 'Dry Fruits & Sweets', defaultQty: 2, defaultUnit: 'kg' },
  { key: 'almonds', name: 'Almonds', nameHi: 'बादाम', category: 'Dry Fruits & Sweets', defaultQty: 1, defaultUnit: 'kg' },
  { key: 'pistachios', name: 'Pistachios', nameHi: 'पिस्ता', category: 'Dry Fruits & Sweets', defaultQty: 500, defaultUnit: 'g' },
  { key: 'poppy_seeds', name: 'Poppy Seeds', nameHi: 'पोस्ता दाना', category: 'Dry Fruits & Sweets', defaultQty: 500, defaultUnit: 'g' },
  { key: 'fox_nuts', name: 'Fox Nuts (Makhana)', nameHi: 'मखाना', category: 'Dry Fruits & Sweets', defaultQty: 2, defaultUnit: 'kg' },
  { key: 'rose_water', name: 'Rose Water', nameHi: 'गुलाब जल', category: 'Dry Fruits & Sweets', defaultQty: 2, defaultUnit: 'bottle' },

  // Spices & Masalas
  { key: 'bay_leaf', name: 'Whole Bay Leaf', nameHi: 'खरा तेजपत्ता', category: 'Spices & Masalas', defaultQty: 250, defaultUnit: 'g' },
  { key: 'tamarind', name: 'Tamarind', nameHi: 'इमली', category: 'Spices & Masalas', defaultQty: 1, defaultUnit: 'kg' },
  { key: 'nigella_seeds', name: 'Nigella Seeds (Mangrela)', nameHi: 'मंगरेला', category: 'Spices & Masalas', defaultQty: 100, defaultUnit: 'g' },
  { key: 'ajwain', name: 'Ajwain / Carom Seeds', nameHi: 'ज्वाइन', category: 'Spices & Masalas', defaultQty: 250, defaultUnit: 'g' },
  { key: 'black_salt', name: 'Black Salt', nameHi: 'काला नमक', category: 'Spices & Masalas', defaultQty: 1, defaultUnit: 'kg' },
  { key: 'laung_bhaskar', name: 'Laung Bhaskar', nameHi: 'लैंग भास्कर', category: 'Spices & Masalas', defaultQty: 1, defaultUnit: 'pkt' },
  { key: 'asafoetida', name: 'Asafoetida (Hing)', nameHi: 'हींग', category: 'Spices & Masalas', defaultQty: 100, defaultUnit: 'g' },
  { key: 'turmeric_powder', name: 'Turmeric Powder', nameHi: 'हल्दी पाउडर', category: 'Spices & Masalas', defaultQty: 2, defaultUnit: 'kg' },
  { key: 'coriander_powder', name: 'Coriander Powder', nameHi: 'धनिया पाउडर', category: 'Spices & Masalas', defaultQty: 2, defaultUnit: 'kg' },
  { key: 'chilli_powder', name: 'Chilli Powder', nameHi: 'मीर्चा पाउडर', category: 'Spices & Masalas', defaultQty: 1, defaultUnit: 'kg' },
  { key: 'panch_phoran', name: 'Panch Phoran', nameHi: 'पचफोरन', category: 'Spices & Masalas', defaultQty: 250, defaultUnit: 'g' },
  { key: 'black_pepper', name: 'Black Pepper', nameHi: 'गोलकी', category: 'Spices & Masalas', defaultQty: 500, defaultUnit: 'g' },
  { key: 'cumin', name: 'Cumin (Jeera)', nameHi: 'जीरा', category: 'Spices & Masalas', defaultQty: 1, defaultUnit: 'kg' },
  { key: 'table_salt', name: 'Table Salt', nameHi: 'सादा नमक', category: 'Spices & Masalas', defaultQty: 5, defaultUnit: 'kg' },
  { key: 'cinnamon', name: 'Cinnamon', nameHi: 'दालचीनी', category: 'Spices & Masalas', defaultQty: 250, defaultUnit: 'g' },
  { key: 'shahi_jeera', name: 'Shahi Jeera', nameHi: 'सहजीरा', category: 'Spices & Masalas', defaultQty: 250, defaultUnit: 'g' },
  { key: 'cloves', name: 'Cloves', nameHi: 'लौंग', category: 'Spices & Masalas', defaultQty: 100, defaultUnit: 'g' },
  { key: 'mace', name: 'Mace (Javitri)', nameHi: 'जावित्री', category: 'Spices & Masalas', defaultQty: 100, defaultUnit: 'g' },
  { key: 'black_cardamom', name: 'Black Cardamom', nameHi: 'बड़ी इलायची', category: 'Spices & Masalas', defaultQty: 250, defaultUnit: 'g' },
  { key: 'green_cardamom', name: 'Green Cardamom', nameHi: 'छोटी इलायची', category: 'Spices & Masalas', defaultQty: 250, defaultUnit: 'g' },
  { key: 'cubeb_pepper', name: 'Cubeb Pepper', nameHi: 'कबाब चीनी', category: 'Spices & Masalas', defaultQty: 100, defaultUnit: 'g' },
  { key: 'saffron_jafar', name: 'Saffron (Jafar)', nameHi: 'जाफर', category: 'Spices & Masalas', defaultQty: 10, defaultUnit: 'g' },
  { key: 'saffron_kesar', name: 'Saffron (Kesar)', nameHi: 'केसर', category: 'Spices & Masalas', defaultQty: 10, defaultUnit: 'g' },
  { key: 'meat_masala', name: 'Meat Masala', nameHi: 'मीट मसाला', category: 'Spices & Masalas', defaultQty: 5, defaultUnit: 'pkt' },
  { key: 'kasuri_methi', name: 'Kasuri Methi', nameHi: 'कसूरी मेथी', category: 'Spices & Masalas', defaultQty: 250, defaultUnit: 'g' },
  { key: 'kitchen_king', name: 'Kitchen King Masala', nameHi: 'किचेन किंग', category: 'Spices & Masalas', defaultQty: 5, defaultUnit: 'pkt' },
  { key: 'kashmiri_chilli', name: 'Kashmiri Chilli', nameHi: 'काश्मीरी मिर्च', category: 'Spices & Masalas', defaultQty: 500, defaultUnit: 'g' },
  { key: 'chaat_masala', name: 'Chaat Masala', nameHi: 'चाट मसाला', category: 'Spices & Masalas', defaultQty: 3, defaultUnit: 'pkt' },
  { key: 'chicken_masala', name: 'Chicken Masala', nameHi: 'चिकेन मसाला', category: 'Spices & Masalas', defaultQty: 5, defaultUnit: 'pkt' },
  { key: 'garam_masala', name: 'Garam Masala', nameHi: 'गरम मसाला', category: 'Spices & Masalas', defaultQty: 500, defaultUnit: 'g' },
  { key: 'tomato_sauce', name: 'Tomato Sauce', nameHi: 'टमाटर सॉस', category: 'Spices & Masalas', defaultQty: 5, defaultUnit: 'bottle' },

  // Vegetables & Fruits
  { key: 'potatoes', name: 'Potatoes', nameHi: 'आलू', category: 'Vegetables & Fruits', defaultQty: 50, defaultUnit: 'kg' },
  { key: 'ginger', name: 'Ginger', nameHi: 'आदी अदरक', category: 'Vegetables & Fruits', defaultQty: 2, defaultUnit: 'kg' },
  { key: 'green_chilli', name: 'Green Chilli', nameHi: 'हरा मिर्चा', category: 'Vegetables & Fruits', defaultQty: 2, defaultUnit: 'kg' },
  { key: 'pointed_gourd', name: 'Pointed Gourd (Parwal)', nameHi: 'परवल', category: 'Vegetables & Fruits', defaultQty: 10, defaultUnit: 'kg' },
  { key: 'cauliflower', name: 'Cauliflower', nameHi: 'फूलगोभी', category: 'Vegetables & Fruits', defaultQty: 15, defaultUnit: 'kg' },
  { key: 'cabbage', name: 'Cabbage', nameHi: 'बंधागोभी', category: 'Vegetables & Fruits', defaultQty: 10, defaultUnit: 'kg' },
  { key: 'capsicum', name: 'Capsicum', nameHi: 'शिमला मिर्च', category: 'Vegetables & Fruits', defaultQty: 5, defaultUnit: 'kg' },
  { key: 'brinjal', name: 'Brinjal', nameHi: 'बैंगन भंटा', category: 'Vegetables & Fruits', defaultQty: 10, defaultUnit: 'kg' },
  { key: 'radish', name: 'Radish', nameHi: 'मूली', category: 'Vegetables & Fruits', defaultQty: 5, defaultUnit: 'kg' },
  { key: 'spinach', name: 'Spinach', nameHi: 'पालक साग', category: 'Vegetables & Fruits', defaultQty: 5, defaultUnit: 'kg' },
  { key: 'tomatoes', name: 'Tomatoes', nameHi: 'टमाटर', category: 'Vegetables & Fruits', defaultQty: 25, defaultUnit: 'kg' },
  { key: 'bottle_gourd', name: 'Bottle Gourd / Pumpkin', nameHi: 'लोकी कद्दू', category: 'Vegetables & Fruits', defaultQty: 10, defaultUnit: 'kg' },
  { key: 'coriander_leaves', name: 'Coriander Leaves', nameHi: 'धनिया पत्ता', category: 'Vegetables & Fruits', defaultQty: 2, defaultUnit: 'kg' },
  { key: 'onions', name: 'Onions', nameHi: 'प्याज', category: 'Vegetables & Fruits', defaultQty: 30, defaultUnit: 'kg' },
  { key: 'garlic', name: 'Garlic', nameHi: 'लहसुन', category: 'Vegetables & Fruits', defaultQty: 3, defaultUnit: 'kg' },
  { key: 'carrots', name: 'Carrots', nameHi: 'गाजर', category: 'Vegetables & Fruits', defaultQty: 10, defaultUnit: 'kg' },
  { key: 'beetroot', name: 'Beetroot', nameHi: 'चुकुन्दर', category: 'Vegetables & Fruits', defaultQty: 5, defaultUnit: 'kg' },
  { key: 'french_beans', name: 'French Beans', nameHi: 'फरसबीन', category: 'Vegetables & Fruits', defaultQty: 5, defaultUnit: 'kg' },
  { key: 'cucumber', name: 'Cucumber', nameHi: 'खीरा', category: 'Vegetables & Fruits', defaultQty: 10, defaultUnit: 'kg' },
  { key: 'lemons', name: 'Lemons', nameHi: 'नींबू', category: 'Vegetables & Fruits', defaultQty: 100, defaultUnit: 'pcs' },
  { key: 'mushrooms', name: 'Mushrooms', nameHi: 'मशरूम', category: 'Vegetables & Fruits', defaultQty: 5, defaultUnit: 'pkt' },
  { key: 'green_peas', name: 'Green Peas', nameHi: 'हरा मटर', category: 'Vegetables & Fruits', defaultQty: 10, defaultUnit: 'kg' },
  { key: 'chinese_banana', name: 'Chinese Banana', nameHi: 'चीनियां केला', category: 'Vegetables & Fruits', defaultQty: 5, defaultUnit: 'dozen' },
  { key: 'pomegranate', name: 'Pomegranate', nameHi: 'अनार', category: 'Vegetables & Fruits', defaultQty: 5, defaultUnit: 'kg' },
  { key: 'apples', name: 'Apples', nameHi: 'सेब', category: 'Vegetables & Fruits', defaultQty: 5, defaultUnit: 'kg' },

  // Dairy & Beverages
  { key: 'paneer', name: 'Paneer', nameHi: 'पनीर', category: 'Dairy & Beverages', defaultQty: 10, defaultUnit: 'kg' },
  { key: 'curd', name: 'Curd', nameHi: 'दही', category: 'Dairy & Beverages', defaultQty: 15, defaultUnit: 'kg' },
  { key: 'khoya', name: 'Khoya', nameHi: 'खोवा', category: 'Dairy & Beverages', defaultQty: 10, defaultUnit: 'kg' },
  { key: 'milk', name: 'Milk', nameHi: 'दूध', category: 'Dairy & Beverages', defaultQty: 50, defaultUnit: 'L' },
  { key: 'tea_leaves', name: 'Tea Leaves', nameHi: 'चायपत्ती', category: 'Dairy & Beverages', defaultQty: 2, defaultUnit: 'kg' },
  { key: 'coffee', name: 'Coffee', nameHi: 'कॉफी', category: 'Dairy & Beverages', defaultQty: 500, defaultUnit: 'g' },
  { key: 'water_bottles', name: 'Drinking Water Bottles', nameHi: 'पानी की बोतल', category: 'Dairy & Beverages', defaultQty: 10, defaultUnit: 'box' },

  // Disposables & Utility
  { key: 'matches', name: 'Matches', nameHi: 'सलाइ', category: 'Disposables & Utility', defaultQty: 10, defaultUnit: 'pkt' },
  { key: 'face_cream', name: 'Face Cream', nameHi: 'फेसक्रीम', category: 'Disposables & Utility', defaultQty: 2, defaultUnit: 'pcs' },
  { key: 'gas_cylinders', name: 'Gas Cylinders', nameHi: 'गैस सिलेंडर', category: 'Disposables & Utility', defaultQty: 4, defaultUnit: 'cylinder' },
  { key: 'markin_cloth', name: 'Markin Cloth', nameHi: 'मरकीन कपड़ा', category: 'Disposables & Utility', defaultQty: 5, defaultUnit: 'pcs' },
  { key: 'leaf_plates', name: 'Leaf Plates (Pattal)', nameHi: 'पत्तल', category: 'Disposables & Utility', defaultQty: 500, defaultUnit: 'pcs' },
  { key: 'glasses', name: 'Glasses', nameHi: 'गीलास', category: 'Disposables & Utility', defaultQty: 500, defaultUnit: 'pcs' },
  { key: 'tea_glasses', name: 'Tea Glasses', nameHi: 'चाय गीलास', category: 'Disposables & Utility', defaultQty: 500, defaultUnit: 'pcs' },
  { key: 'bowls', name: 'Bowls (Katori)', nameHi: 'कटोरी', category: 'Disposables & Utility', defaultQty: 500, defaultUnit: 'pcs' },
  { key: 'snack_plates', name: 'Snack Plates', nameHi: 'नास्ता प्लेट', category: 'Disposables & Utility', defaultQty: 500, defaultUnit: 'pcs' },
  { key: 'munni_large_small', name: 'Munni (Large, Small)', nameHi: 'मोनी बड़ा, छोटा', category: 'Disposables & Utility', defaultQty: 10, defaultUnit: 'pkt' },
  { key: 'polythene_bags', name: 'Polythene Bags', nameHi: 'पोलोथीन', category: 'Disposables & Utility', defaultQty: 5, defaultUnit: 'kg' },
  { key: 'cups', name: 'Cups', nameHi: 'कप', category: 'Disposables & Utility', defaultQty: 500, defaultUnit: 'pcs' },
  { key: 'paper_napkins', name: 'Paper Napkins', nameHi: 'पेपर नैपकिन', category: 'Disposables & Utility', defaultQty: 10, defaultUnit: 'pkt' },
  { key: 'aluminium_foil', name: 'Aluminium Foil', nameHi: 'एल्युमिनियम फॉयल', category: 'Disposables & Utility', defaultQty: 4, defaultUnit: 'roll' },
  { key: 'dishwash_liquid', name: 'Dishwash Liquid / Soap', nameHi: 'बर्तन धोने का साबुन', category: 'Disposables & Utility', defaultQty: 2, defaultUnit: 'L' },
  { key: 'detergent', name: 'Detergent Powder', nameHi: 'सर्फ / डिटर्जेंट', category: 'Disposables & Utility', defaultQty: 2, defaultUnit: 'kg' },

  // Pooja & Samagri
  { key: 'camphor', name: 'Camphor (Kapoor)', nameHi: 'कपूर', category: 'Pooja & Samagri', defaultQty: 250, defaultUnit: 'g' },
  { key: 'agarbatti', name: 'Incense Sticks (Agarbatti)', nameHi: 'अगरबत्ती', category: 'Pooja & Samagri', defaultQty: 5, defaultUnit: 'pkt' },
  { key: 'kalawa', name: 'Sacred Thread (Kalawa / Raksha)', nameHi: 'कलावा / रक्षा सूत्र', category: 'Pooja & Samagri', defaultQty: 5, defaultUnit: 'roll' },
  { key: 'roli_sindoor', name: 'Roli & Kumkum', nameHi: 'रोली / कुमकुम', category: 'Pooja & Samagri', defaultQty: 5, defaultUnit: 'pkt' },
  { key: 'supari', name: 'Betel Nuts (Supari)', nameHi: 'सुपारी', category: 'Pooja & Samagri', defaultQty: 500, defaultUnit: 'g' },
  { key: 'coconut_pooja', name: 'Pooja Coconut', nameHi: 'नारियल (पूजा)', category: 'Pooja & Samagri', defaultQty: 11, defaultUnit: 'pcs' },
  { key: 'cotton_wick', name: 'Cotton Wicks (Rui Batti)', nameHi: 'रुई बत्ती', category: 'Pooja & Samagri', defaultQty: 5, defaultUnit: 'pkt' },
  { key: 'ganga_jal', name: 'Ganga Jal', nameHi: 'गंगाजल', category: 'Pooja & Samagri', defaultQty: 2, defaultUnit: 'bottle' },
];
