// Sample distributor data: shops, products (with local alias names) used on first start.
export const SHOPS = [
  { id: 's1', name: 'Murugan Stores', area: 'T. Nagar', phone: '+91 98400 11111', lang: 'ta-IN' },
  { id: 's2', name: 'Sri Balaji Kirana', area: 'Mylapore', phone: '+91 98400 22222', lang: 'ta-IN' },
  { id: 's3', name: 'Sharma General Store', area: 'Sowcarpet', phone: '+91 98400 33333', lang: 'hi-IN' },
  { id: 's4', name: 'Lakshmi Provisions', area: 'Adyar', phone: '+91 98400 44444', lang: 'en-IN' },
  { id: 's5', name: 'Ganesh Departmental', area: 'Velachery', phone: '+91 98400 55555', lang: 'ta-IN' },
];

// [sku, name, pack, rate, typical order qty, aliases...]
const P = [
  ['PG50', 'Parle-G Biscuit', '50g', 5, 20, 'parle g', 'parle', 'parle small', 'parle chinna packet', 'parle g small', 'பார்லே', 'பார்லே ஜி', 'पारले', 'पारले जी'],
  ['PG250', 'Parle-G Biscuit', '250g', 25, 10, 'parle big', 'parle periya packet', 'parle g big', 'parle family pack'],
  ['GD100', 'Britannia Good Day Butter', '100g', 30, 10, 'good day', 'goodday', 'குட் டே', 'गुड डे'],
  ['MM75', 'Britannia Marie Gold', '75g', 10, 15, 'marie', 'marie gold', 'மேரி', 'मैरी'],
  ['BB50', 'Britannia Bourbon', '50g', 10, 15, 'bourbon', 'போர்பன்'],
  ['SE1K', 'Surf Excel Easy Wash', '1kg', 130, 5, 'surf', 'surf blue', 'surf excel', 'surf periya packet', 'surf 1kg', 'சர்ப்', 'சர்ஃப்', 'सर्फ', 'सर्फ एक्सेल'],
  ['SE500', 'Surf Excel Easy Wash', '500g', 68, 10, 'surf small', 'surf chinna packet', 'surf 500g', 'surf half kilo'],
  ['RIN1K', 'Rin Detergent Powder', '1kg', 90, 5, 'rin', 'rin powder', 'ரின்', 'रिन'],
  ['TD1K', 'Tide Plus', '1kg', 115, 5, 'tide', 'டைட்', 'टाइड'],
  ['VB155', 'Vim Bar', '155g', 12, 20, 'vim', 'vim bar', 'vim soap', 'விம்', 'विम'],
  ['HM100', 'Hamam Soap', '100g', 38, 12, 'hamam', 'hamaam', 'ஹமாம்', 'हमाम'],
  ['LB100', 'Lifebuoy Soap', '100g', 32, 12, 'lifebuoy', 'lifeboy', 'லைப்பாய்', 'लाइफबॉय'],
  ['LX100', 'Lux Soap', '100g', 36, 12, 'lux', 'லக்ஸ்', 'लक्स'],
  ['DT100', 'Dettol Soap', '100g', 45, 10, 'dettol', 'dettol soap', 'டெட்டால்', 'डेटॉल'],
  ['MS75', 'Medimix Soap', '75g', 40, 10, 'medimix', 'மெடிமிக்ஸ்'],
  ['CP100', 'Colgate Strong Teeth', '100g', 55, 10, 'colgate', 'colgate paste', 'paste', 'கோல்கேட்', 'कोलगेट'],
  ['CC100', 'Close Up Red Hot', '100g', 60, 6, 'close up', 'closeup', 'க்ளோஸ் அப்'],
  ['CS180', 'Clinic Plus Shampoo Sachet', 'strip of 16', 16, 10, 'clinic plus', 'clinic', 'shampoo', 'கிளினிக் பிளஸ்', 'क्लिनिक प्लस'],
  ['CH180', 'Chik Shampoo Sachet', 'strip of 16', 16, 10, 'chik', 'chik shampoo', 'சிக்'],
  ['PA175', 'Parachute Coconut Oil', '175ml', 85, 6, 'parachute', 'coconut oil', 'thengai ennai', 'தேங்காய் எண்ணெய்', 'பாராசூட்', 'पैराशूट'],
  ['GS1L', 'Gold Winner Sunflower Oil', '1L', 145, 6, 'gold winner', 'sunflower oil', 'oil', 'கோல்ட் வின்னர்', 'எண்ணெய்'],
  ['FF1L', 'Fortune Sunflower Oil', '1L', 150, 6, 'fortune', 'fortune oil', 'फॉर्च्यून'],
  ['AA5K', 'Aashirvaad Atta', '5kg', 275, 4, 'aashirvaad', 'ashirvad', 'atta', 'aata', 'wheat flour', 'ஆட்டா', 'आटा', 'आशीर्वाद'],
  ['TS1K', 'Tata Salt', '1kg', 28, 20, 'tata salt', 'salt', 'uppu', 'உப்பு', 'नमक', 'टाटा नमक'],
  ['TT250', 'Tata Tea Premium', '250g', 135, 6, 'tata tea', 'tea', 'tea powder', 'chai', 'tata chai', 'டீ தூள்', 'चाय', 'चायपत्ती'],
  ['BR500', '3 Roses Tea', '250g', 140, 6, '3 roses', 'three roses', 'த்ரீ ரோஸஸ்'],
  ['BC200', 'Bru Coffee', '200g', 190, 4, 'bru', 'coffee', 'bru coffee', 'காபி', 'புரூ', 'कॉफी'],
  ['MG70', 'Maggi Noodles', '70g', 14, 24, 'maggi', 'noodles', 'மேகி', 'मैगी'],
  ['SF70', 'Sunfeast Yippee Noodles', '70g', 14, 24, 'yippee', 'yippee noodles', 'sunfeast yippee'],
  ['LY52', 'Lays Classic Salted', '52g', 20, 20, 'lays', 'lays chips', 'chips', 'லேஸ்', 'लेज़'],
  ['KK40', 'Kurkure Masala Munch', '40g', 10, 20, 'kurkure', 'குர்குரே', 'कुरकुरे'],
  ['DM90', 'Dairy Milk', '13g', 10, 30, 'dairy milk', 'cadbury', 'chocolate', 'டெய்ரி மில்க்', 'डेयरी मिल्क'],
  ['AP1K', 'Aachi Sambar Powder', '200g', 62, 6, 'aachi', 'aachi sambar', 'sambar powder', 'சாம்பார் பொடி', 'ஆச்சி'],
  ['SK1K', 'Sakthi Chilli Powder', '200g', 58, 6, 'sakthi', 'chilli powder', 'milagai thool', 'மிளகாய் தூள்', 'சக்தி'],
  ['SG1K', 'Madhur Sugar', '1kg', 48, 10, 'sugar', 'sakkarai', 'சர்க்கரை', 'चीनी', 'शक्कर'],
  ['IR1K', 'Ponni Raw Rice', '1kg', 62, 10, 'ponni', 'rice', 'arisi', 'அரிசி', 'चावल'],
  ['TD500', 'Toor Dal', '500g', 85, 8, 'toor dal', 'dal', 'paruppu', 'thuvaram paruppu', 'பருப்பு', 'दाल', 'तूर दाल'],
  ['HP500', 'Harpic Toilet Cleaner', '500ml', 98, 4, 'harpic', 'ஹார்பிக்', 'हार्पिक'],
  ['GN50', 'Good Knight Refill', '45ml', 80, 6, 'good knight', 'goodnight', 'mosquito refill', 'குட் நைட்'],
  ['AM500', 'Aavin Ghee', '500ml', 330, 3, 'ghee', 'aavin ghee', 'நெய்', 'घी'],
];

export const PRODUCTS = P.map(([sku, name, pack, rate, typical, ...aliases]) => ({
  sku, name, pack, rate, typical, aliases, inStock: sku !== 'HM100', // Hamam out of stock to show substitution
}));

export const SUBSTITUTES = { HM100: 'MS75' };

// Demo orders judges can try without speaking.
export const DEMOS = [
  { shop: 's1', lang: 'ta-IN', label: 'Tamil + English',
    text: 'Anna, pathu Parle G chinna packet, anju surf blue one kilo, rendu box Hamam, moonu tata salt' },
  { shop: 's3', lang: 'hi-IN', label: 'Hindi + English',
    text: 'Bhaiya das packet Maggi, paanch Lifebuoy, do Aashirvaad atta, teen Tata chai bhejo' },
  { shop: 's4', lang: 'en-IN', label: 'English, noisy shop',
    text: 'uh 12 good day, 6 colgate, 4 ... gold winner oil, and 100 dairy milk please' },
];
