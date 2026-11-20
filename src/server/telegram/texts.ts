import "server-only";

/** Bot texts. HTML parse mode — no user input is ever placed here unescaped. */
export type BotLang = "uz" | "ru";

export const botLang = (code: string | null | undefined): BotLang => (code?.toLowerCase().startsWith("ru") ? "ru" : "uz");

const uz = {
  welcome:
    "🎂 <b>SOLIHA COOKING</b> — tortlar olamiga xush kelibsiz!\n\n<i>Halol va pokiza! Sifat, birinchi o'rinda!</i>\n\nShu yerning o'zida menyuni ko'rish, buyurtma berish, maxsus tort so'rash, stol band qilish va buyurtmalaringizni kuzatish mumkin.",
  chooseLang: "🌐 Tilni tanlang / Выберите язык",
  langSaved: "✅ Til: O'zbekcha",
  menuHint: "Quyidagi menyudan tanlang 👇",
  // main keyboard
  kMenu: "🎂 Tortlar va mahsulotlar",
  kCart: "🛒 Savat va buyurtma",
  kCustom: "🎨 Maxsus tort",
  kCafe: "🍽 Kafe menyusi",
  kReserve: "📅 Stol band qilish",
  kOrders: "📦 Buyurtmalarim",
  kPromos: "🎁 Aksiyalar",
  kAddress: "📍 Manzil",
  kContact: "📞 Aloqa",
  kProfile: "👤 Profilim",
  kLang: "🌐 Til",
  kHelp: "❓ Yordam",
  // web app openers
  open: "Ochish",
  openMenu: "🎂 Menyuni ochish",
  openCart: "🛒 Savatni ochish",
  openCustom: "🎨 So'rov qoldirish",
  openCafe: "🍽 Kafe menyusini ochish",
  openReserve: "📅 Band qilish",
  openAccount: "👤 Kabinetni ochish",
  openOrder: "📄 Buyurtmani ko'rish",
  openApp: "🎂 Ilovani ochish",
  allProducts: "Barcha mahsulotlar",
  menuText: "🎂 <b>Menyu</b>\n\nKategoriyani tanlang — ilova Telegram ichida ochiladi.",
  cartText: "🛒 Savatingiz va buyurtmani rasmiylashtirish ilovada.",
  customText: "🎨 <b>Maxsus tort</b>\n\nTa'm, shakl, rang, yozuv va namunaviy rasmlarni yuboring — administrator narx taklif qiladi.\n\nShu chatning o'zida savollarga javob berib buyurtma qilishingiz yoki to'liq formani ochishingiz mumkin.",
  customInChat: "💬 Shu yerda buyurtma berish",
  cakeExpired: "⏳ Bu so'rov eskirgan. «🎨 Maxsus tort» orqali qaytadan boshlang.",
  cafeText: "🍽 <b>Kafe menyusi</b> — desertlar, pishiriqlar va ichimliklar.",
  reserveText: "📅 <b>Stol band qilish</b>\n\nSana, vaqt va mehmonlar sonini tanlang — faqat bo'sh vaqtlar ko'rsatiladi.",
  // account
  needLink:
    "🔐 Buyurtmalaringizni ko'rish va holat haqida xabar olish uchun hisobingizni ulang.\n\nPastdagi tugmani bosib, telefon raqamingizni yuboring.",
  shareContact: "📱 Raqamni yuborish",
  ownContactOnly: "⛔ Faqat o'zingizning raqamingizni tugma orqali yuboring.",
  linked: "✅ Hisobingiz ulandi! Endi buyurtmalaringiz holati shu yerga keladi.",
  linkExpired: "⌛ Havola eskirgan. Saytda qaytadan urinib ko'ring.",
  linkedStaff: "✅ Telegramingiz xodim hisobingizga ulandi. Bildirishnomalar shu chatga keladi. /admin — boshqaruv.",
  linkedGroup: "✅ Bu guruh SOLIHA COOKING bildirishnomalariga ulandi. Sozlamalar: Admin → Bildirishnomalar.",
  // orders
  noOrders: "📦 Hozircha buyurtmalaringiz yo'q.",
  ordersTitle: "📦 <b>So'nggi buyurtmalaringiz</b>",
  // profile
  profileTitle: "👤 <b>Profil</b>",
  profileNotLinked: "Hisob ulanmagan.",
  notifOrders: "Buyurtma xabarlari",
  notifMarketing: "Aksiya xabarlari",
  on: "yoqilgan ✅",
  off: "o'chirilgan",
  toggleOrders: "🔔 Buyurtma xabarlari",
  toggleMarketing: "🎁 Aksiya xabarlari",
  unlink: "🔓 Hisobni uzish",
  unlinked: "Hisob uzildi. Qayta ulash uchun /start.",
  saved: "Saqlandi",
  // info
  noPromos: "🎁 Hozircha faol aksiyalar yo'q. Yangiliklarni kanalimizda kuzating.",
  promosTitle: "🎁 <b>Aksiyalar</b>",
  addressTitle: "📍 <b>Bizning manzil</b>",
  contactTitle: "📞 <b>Aloqa</b>",
  hoursNotSet: "Ish vaqti tez orada e'lon qilinadi.",
  help:
    "❓ <b>Yordam</b>\n\n/start — bosh menyu\n/menu — menyu\n/orders — buyurtmalarim\n/customcake — maxsus tort\n/reservation — stol band qilish\n/profile — profil va xabarlar\n/language — tilni o'zgartirish\n/contact — aloqa\n\nSavol bo'lsa, «📞 Aloqa» orqali bog'laning.",
  // admin
  notStaff: "⛔ Bu buyruq faqat xodimlar uchun. Xodim bo'lsangiz, Admin → Bildirishnomalar → «Telegramimni ulash» tugmasini bosing.",
  adminTitle: "🛠 <b>Boshqaruv</b>",
  openAdmin: "🛠 Admin panel",
  openKitchen: "👩‍🍳 Oshxona",
  openCourier: "🚚 Yetkazishlarim",
  dashboard: "📊 Bugun",
  newOrders: "🆕 Yangi buyurtmalar",
  noNewOrders: "Yangi buyurtmalar yo'q ✅",
  unknown: "Tushunmadim 🙂 Menyudan tanlang yoki /help.",
};

const ru: typeof uz = {
  welcome:
    "🎂 <b>SOLIHA COOKING</b> — добро пожаловать в мир тортов!\n\n<i>Халяль и чистота! Качество — прежде всего!</i>\n\nЗдесь можно смотреть меню, оформлять заказы, заказывать торт на заказ, бронировать стол и отслеживать заказы.",
  chooseLang: "🌐 Tilni tanlang / Выберите язык",
  langSaved: "✅ Язык: Русский",
  menuHint: "Выберите в меню ниже 👇",
  kMenu: "🎂 Торты и продукты",
  kCart: "🛒 Корзина и заказ",
  kCustom: "🎨 Торт на заказ",
  kCafe: "🍽 Меню кафе",
  kReserve: "📅 Бронь стола",
  kOrders: "📦 Мои заказы",
  kPromos: "🎁 Акции",
  kAddress: "📍 Адрес",
  kContact: "📞 Контакты",
  kProfile: "👤 Профиль",
  kLang: "🌐 Язык",
  kHelp: "❓ Помощь",
  open: "Открыть",
  openMenu: "🎂 Открыть меню",
  openCart: "🛒 Открыть корзину",
  openCustom: "🎨 Оставить заявку",
  openCafe: "🍽 Открыть меню кафе",
  openReserve: "📅 Забронировать",
  openAccount: "👤 Открыть кабинет",
  openOrder: "📄 Открыть заказ",
  openApp: "🎂 Открыть приложение",
  allProducts: "Все продукты",
  menuText: "🎂 <b>Меню</b>\n\nВыберите категорию — приложение откроется внутри Telegram.",
  cartText: "🛒 Корзина и оформление заказа — в приложении.",
  customText: "🎨 <b>Торт на заказ</b>\n\nУкажите вкус, форму, цвета, надпись и пришлите фото-примеры — администратор предложит цену.\n\nМожно оформить прямо в этом чате, ответив на вопросы, или открыть полную форму.",
  customInChat: "💬 Оформить прямо здесь",
  cakeExpired: "⏳ Эта заявка устарела. Начните заново через «🎨 Торт на заказ».",
  cafeText: "🍽 <b>Меню кафе</b> — десерты, выпечка и напитки.",
  reserveText: "📅 <b>Бронь стола</b>\n\nВыберите дату, время и число гостей — показываются только свободные слоты.",
  needLink:
    "🔐 Чтобы видеть свои заказы и получать уведомления о статусе, подключите аккаунт.\n\nНажмите кнопку ниже и отправьте свой номер телефона.",
  shareContact: "📱 Отправить номер",
  ownContactOnly: "⛔ Отправьте свой собственный номер кнопкой.",
  linked: "✅ Аккаунт подключён! Теперь статусы заказов будут приходить сюда.",
  linkExpired: "⌛ Ссылка устарела. Попробуйте ещё раз на сайте.",
  linkedStaff: "✅ Ваш Telegram подключён к аккаунту сотрудника. Уведомления будут приходить сюда. /admin — управление.",
  linkedGroup: "✅ Эта группа подключена к уведомлениям SOLIHA COOKING. Настройки: Админ → Уведомления.",
  noOrders: "📦 У вас пока нет заказов.",
  ordersTitle: "📦 <b>Ваши последние заказы</b>",
  profileTitle: "👤 <b>Профиль</b>",
  profileNotLinked: "Аккаунт не подключён.",
  notifOrders: "Уведомления о заказах",
  notifMarketing: "Уведомления об акциях",
  on: "включены ✅",
  off: "выключены",
  toggleOrders: "🔔 Уведомления о заказах",
  toggleMarketing: "🎁 Уведомления об акциях",
  unlink: "🔓 Отключить аккаунт",
  unlinked: "Аккаунт отключён. Чтобы подключить снова — /start.",
  saved: "Сохранено",
  noPromos: "🎁 Сейчас активных акций нет. Следите за новостями в нашем канале.",
  promosTitle: "🎁 <b>Акции</b>",
  addressTitle: "📍 <b>Наш адрес</b>",
  contactTitle: "📞 <b>Контакты</b>",
  hoursNotSet: "Режим работы скоро будет объявлен.",
  help:
    "❓ <b>Помощь</b>\n\n/start — главное меню\n/menu — меню\n/orders — мои заказы\n/customcake — торт на заказ\n/reservation — бронь стола\n/profile — профиль и уведомления\n/language — сменить язык\n/contact — контакты\n\nЕсть вопросы — «📞 Контакты».",
  notStaff: "⛔ Команда только для сотрудников. Если вы сотрудник, нажмите «Подключить мой Telegram» в Админ → Уведомления.",
  adminTitle: "🛠 <b>Управление</b>",
  openAdmin: "🛠 Админ-панель",
  openKitchen: "👩‍🍳 Кухня",
  openCourier: "🚚 Мои доставки",
  dashboard: "📊 Сегодня",
  newOrders: "🆕 Новые заказы",
  noNewOrders: "Новых заказов нет ✅",
  unknown: "Не понял 🙂 Выберите в меню или /help.",
};

export const texts = { uz, ru };
export type BotTexts = typeof uz;
export const T = (lang: BotLang): BotTexts => texts[lang];

/** Every label of a main-keyboard button, in both languages → action. */
export const KEYBOARD_ACTIONS: Record<string, string> = Object.fromEntries(
  (["uz", "ru"] as const).flatMap((l) =>
    (
      [
        ["kMenu", "menu"], ["kCart", "cart"], ["kCustom", "customcake"], ["kCafe", "cafe"], ["kReserve", "reservation"],
        ["kOrders", "orders"], ["kPromos", "promos"], ["kAddress", "address"], ["kContact", "contact"],
        ["kProfile", "profile"], ["kLang", "language"], ["kHelp", "help"],
      ] as const
    ).map(([key, action]) => [texts[l][key], action]),
  ),
);
