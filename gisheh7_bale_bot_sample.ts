import axios, { AxiosInstance } from "axios";

interface LoginState {
  phone?: string;
  otp?: string;
  token?: string;
  loginAttempts: number;
  otpGeneratedAt?: number;
}

interface UserSession {
  userId: number;
  currentMenu: string;
  selectedCityId?: string;
  selectedCinemaId?: number;
  loginState?: LoginState;
}
interface BaleUser {
  id: number;
  is_bot: boolean;
  first_name: string;
  last_name?: string;
  username?: string;
}

interface BaleChat {
  id: number;
  type: "private" | "group" | "supergroup" | "channel";
  title?: string;
  username?: string;
  first_name?: string;
  last_name?: string;
}

interface BaleMessage {
  message_id: number;
  from?: BaleUser;
  date: number;
  chat: BaleChat;
  text?: string;
  photo?: any[];
  document?: any;
  audio?: any;
  video?: any;
  voice?: any;
  sticker?: any;
  reply_to_message?: BaleMessage;
}

interface BaleUpdate {
  update_id: number;
  message?: BaleMessage;
  edited_message?: BaleMessage;
  callback_query?: any;
}

interface BaleKeyboard {
  keyboard: string[][];
  resize_keyboard?: boolean;
  one_time_keyboard?: boolean;
  selective?: boolean;
}

interface BaleInlineKeyboard {
  inline_keyboard: BaleInlineKeyboardButton[][];
}

interface BaleInlineKeyboardButton {
  text: string;
  callback_data?: string;
  url?: string;
}

interface SendMessageOptions {
  parse_mode?: "HTML" | "Markdown";
  disable_web_page_preview?: boolean;
  disable_notification?: boolean;
  reply_to_message_id?: number;
  reply_markup?: BaleKeyboard | BaleInlineKeyboard;
}

// API Types
interface City {
  title: string;
  ord: number;
}

interface Cinema {
  id: number;
  title: string;
  slug: string;
  cityId: string;
  thumbnail: string;
  address: string;
  rateStar: number;
  rateStarCount: number;
  note: string;
  empty_release_message: string;
  weight: number;
}

interface Movie {
  id: string;
  eventType: string;
  title: string;
  thumbnail: string;
  url: string;
}

// User session management
interface UserSession {
  userId: number;
  currentMenu: string;
  selectedCityId?: string;
  selectedCinemaId?: number;
}

class BaleBot {
  private api: AxiosInstance;
  private token: string;
  private baseUrl: string;
  private isPolling: boolean = false;
  private lastUpdateId: number = 0;
  private userSessions: Map<number, UserSession> = new Map();
  private OTP_EXPIRY_MINUTES = 5;
  private MAX_LOGIN_ATTEMPTS = 3;
  async generateOTP(phone: string): Promise<boolean> {
    try {
      const response = await axios.post(
        "https://gateway.gisheh7.ir/user/v1/public/auth/otp/generate",
        { phone }
      );
      return response.status === 200;
    } catch (error) {
      console.error("Error generating OTP:", error);
      return false;
    }
  }
  async verifyOTP(phone: string, otp: string): Promise<string | null> {
    try {
      const response = await axios.post(
        "https://gateway.gisheh7.ir/user/v1/public/auth/customer/login",
        { phone, otp }
      );
      return response.data?.token || null;
    } catch (error) {
      console.error("Error verifying OTP:", error);
      return null;
    }
  }
  async showLoginMenu(chatId: number): Promise<void> {
    const loginText = `🔐 ورود به حساب کاربری

برای ورود به حساب کاربری خود در گیشه ۷، لطفاً شماره موبایل خود را وارد کنید (مثال: 09123456789)`;

    const keyboard = this.createInlineKeyboard([
      [{ text: "🔙 بازگشت", callback_data: "back_main" }],
    ]);

    await this.sendMessage(chatId, loginText, {
      reply_markup: keyboard,
    });
  }
  async showOTPEntry(chatId: number, phone: string): Promise<void> {
    const otpText = `📱 کد تأیید برای شماره ${phone} ارسال شد

لطفاً کد ۴ رقمی دریافتی را وارد کنید:

(کد تأیید پس از ${this.OTP_EXPIRY_MINUTES} دقیقه منقضی می‌شود)`;

    const keyboard = this.createInlineKeyboard([
      [{ text: "🔙 بازگشت", callback_data: "back_login" }],
    ]);

    await this.sendMessage(chatId, otpText, {
      reply_markup: keyboard,
    });
  }
  async showLoggedInMenu(chatId: number): Promise<void> {
    const welcomeText = `✅ شما با موفقیت وارد حساب کاربری خود شدید.

اکنون می‌توانید از امکانات ویژه کاربران عضو استفاده کنید.`;

    const keyboard = this.createInlineKeyboard([
      [{ text: "🔙 بازگشت", callback_data: "back_main" }],
      [{ text: "🚪 خروج از حساب", callback_data: "logout" }],
    ]);

    await this.sendMessage(chatId, welcomeText, {
      reply_markup: keyboard,
    });
  }

  constructor(token: string) {
    this.token = token;
    this.baseUrl = `https://tapi.bale.ai/bot${token}`;
    this.api = axios.create({
      baseURL: this.baseUrl,
      timeout: 10000,
    });
  }

  async getMe(): Promise<BaleUser> {
    try {
      const response = await this.api.get("/getMe");
      console.log("userData", response);
      return response.data.result;
    } catch (error) {
      console.error("Error getting bot info:", error);
      throw error;
    }
  }

  async sendMessage(
    chatId: number | string,
    text: string,
    options: SendMessageOptions = {}
  ): Promise<BaleMessage> {
    try {
      const response = await this.api.post("/sendMessage", {
        chat_id: chatId,
        text,
        ...options,
      });
      return response.data.result;
    } catch (error) {
      console.error("Error sending message:", error);
      throw error;
    }
  }

  async sendPhoto(
    chatId: number | string,
    photo: string,
    caption?: string,
    options: SendMessageOptions = {}
  ): Promise<BaleMessage> {
    try {
      const response = await this.api.post("/sendPhoto", {
        chat_id: chatId,
        photo,
        caption,
        ...options,
      });
      return response.data.result;
    } catch (error) {
      console.error("Error sending photo:", error);
      throw error;
    }
  }

  // Get updates from Bale
  async getUpdates(
    offset?: number,
    limit: number = 100
  ): Promise<BaleUpdate[]> {
    try {
      const response = await this.api.get("/getUpdates", {
        params: {
          offset,
          limit,
          timeout: 30,
        },
      });
      console.log("getupdate",response)
      return response.data.result;
    } catch (error) {
      console.error("Error getting updates:", error);
      throw error;
    }
  }

  createKeyboard(
    buttons: string[][],
    options: Partial<BaleKeyboard> = {}
  ): BaleKeyboard {
    return {
      keyboard: buttons,
      resize_keyboard: true,
      one_time_keyboard: false,
      ...options,
    };
  }

  createInlineKeyboard(
    buttons: BaleInlineKeyboardButton[][]
  ): BaleInlineKeyboard {
    return {
      inline_keyboard: buttons,
    };
  }

  // Answer callback query
  async answerCallbackQuery(
    callbackQueryId: string,
    text?: string,
    showAlert: boolean = false
  ): Promise<boolean> {
    try {
      const response = await this.api.post("/answerCallbackQuery", {
        callback_query_id: callbackQueryId,
        text,
        show_alert: showAlert,
      });
      return response.data.result;
    } catch (error) {
      console.error("Error answering callback query:", error);
      throw error;
    }
  }

  // Edit message text
  async editMessageText(
    chatId: number | string,
    messageId: number,
    text: string,
    options: SendMessageOptions = {}
  ): Promise<BaleMessage> {
    try {
      const response = await this.api.post("/editMessageText", {
        chat_id: chatId,
        message_id: messageId,
        text,
        ...options,
      });
      return response.data.result;
    } catch (error) {
      console.error("Error editing message:", error);
      throw error;
    }
  }

  // Get user session
  getUserSession(userId: number): UserSession {
    if (!this.userSessions.has(userId)) {
      this.userSessions.set(userId, {
        userId,
        currentMenu: "main",
      });
    }
    return this.userSessions.get(userId)!;
  }

  // Update user session
  updateUserSession(userId: number, updates: Partial<UserSession>): void {
    const session = this.getUserSession(userId);
    this.userSessions.set(userId, { ...session, ...updates });
  }

  // API calls
  async getCities(): Promise<Record<string, City>> {
    try {
      const response = await axios.get(
        "https://gateway.gisheh7.ir/order/v1/public/base"
      );
      return response.data.city_new;
    } catch (error) {
      console.error("Error fetching cities:", error);
      throw error;
    }
  }

  async getCinemas(cityId: string): Promise<Cinema[]> {
    try {
      const response = await axios.get(
        `https://gateway.gisheh7.ir/order/v1/public/cinema?cityId=${cityId}`
      );
      return response.data;
    } catch (error) {
      console.error("Error fetching cinemas:", error);
      throw error;
    }
  }

  async getMovies(): Promise<Movie[]> {
    try {
      const response = await axios.get(
        "https://gateway.gisheh7.ir/order/v1/public/events/movie?category=SCREENING",
        {
          headers: {
            accept: "application/json, text/plain, */*",
            "accept-language": "en,en-US;q=0.9",
            priority: "u=1, i",
            "sec-ch-ua":
              '"Not)A;Brand";v="8", "Chromium";v="138", "Google Chrome";v="138"',
            "sec-ch-ua-mobile": "?0",
            "sec-ch-ua-platform": '"Windows"',
            "sec-fetch-dest": "empty",
            "sec-fetch-mode": "cors",
            "sec-fetch-site": "same-site",
          },
        }
      );
      return response.data;
    } catch (error) {
      console.error("Error fetching movies:", error);
      return [];
    }
  }

  async showMainMenu(chatId: number): Promise<void> {
    const session = this.getUserSession(chatId);
    const isLoggedIn = !!session.loginState?.token;

    const welcomeText = `🎬 به گیشه ۷ خوش آمدید!

شما از طریق این لینک به موارد زیر دسترسی دارید

🎪 سینماها - مشاهده لیست کامل سینماهای موجود در شهرتان
• دسترسی به اطلاعات کامل سینماها
• مشاهده آدرس و امتیاز سینماها
• لینک مستقیم به صفحه سینما در وب‌سایت

🎬 فیلم‌ها - مشاهده فیلم‌های در حال اکران
• لیست کامل فیلم‌های روز
• تصاویر و توضیحات فیلم‌ها
• لینک مستقیم به صفحه فیلم در وب‌سایت

🏙️ شهرها - انتخاب شهر مورد نظر
• لیست کامل شهرهای دارای سینما
• جستجو بر اساس شهر انتخابی

${isLoggedIn ? "✅ شما وارد حساب کاربری خود شده‌اید" : "🔐 ورود به حساب کاربری"}

برای شروع، یکی از گزینه‌های زیر را انتخاب کنید:`;

    const keyboardButtons = [
      [
        { text: "🎪 سینماها", callback_data: "menu_cinemas" },
        { text: "🎬 فیلم‌ها", callback_data: "menu_movies" },
      ],
      [{ text: "ℹ️ راهنما", callback_data: "menu_help" }],
    ];

    // Add login/logout button based on auth state
    if (isLoggedIn) {
      keyboardButtons.push([
        { text: "🚪 خروج از حساب", callback_data: "logout" },
      ]);
    } else {
      keyboardButtons[1].push({ text: "🔐 ورود", callback_data: "menu_login" });
    }

    const keyboard = this.createInlineKeyboard(keyboardButtons);

    await this.sendMessage(chatId, welcomeText, {
      reply_markup: keyboard,
    });
  }
 
  async getMovieDetails(movieId: any): Promise<any> {
    try {
      const response = await axios.get(
        `https://gateway.gisheh7.ir/order/v1/public/events/${movieId}?eventType=samfa`,
        {
          headers: {
            accept: "application/json, text/plain, */*",
            "accept-language": "en,en-US;q=0.9",
            priority: "u=1, i",
            "sec-ch-ua":
              '"Not)A;Brand";v="8", "Chromium";v="138", "Google Chrome";v="138"',
            "sec-ch-ua-mobile": "?0",
            "sec-ch-ua-platform": '"Windows"',
            "sec-fetch-dest": "empty",
            "sec-fetch-mode": "cors",
            "sec-fetch-site": "same-site",
          },
        }
      );
      console.log("response", response);
      return response.data;
    } catch (error) {
      console.log("error getting movie detail");
    }
  }

  async showCitiesMenu(chatId: number): Promise<void> {
    try {
      const cities = await this.getCities();
      const cityButtons: BaleInlineKeyboardButton[][] = [];

      // Convert cities object to array and sort by title
      const cityArray = Object.entries(cities).map(([id, city]) => ({
        id,
        ...city,
      }));
      cityArray.sort((a, b) => a.title.localeCompare(b.title));

      // Create buttons in rows of 2
      for (let i = 0; i < cityArray.length; i += 2) {
        const row: BaleInlineKeyboardButton[] = [];
        row.push({
          text: cityArray[i].title,
          callback_data: `city_${cityArray[i].id}`,
        });
        if (i + 1 < cityArray.length) {
          row.push({
            text: cityArray[i + 1].title,
            callback_data: `city_${cityArray[i + 1].id}`,
          });
        }
        cityButtons.push(row);
      }

      // Add back button
      cityButtons.push([{ text: "🔙 بازگشت", callback_data: "back_main" }]);

      const keyboard = this.createInlineKeyboard(cityButtons);

      await this.sendMessage(chatId, "🏙️ شهر مورد نظر خود را انتخاب کنید:", {
        reply_markup: keyboard,
      });
    } catch (error) {
      await this.sendMessage(
        chatId,
        "❌ خطا در دریافت لیست شهرها. لطفاً دوباره تلاش کنید."
      );
    }
  }

  async showCinemas(chatId: number, cityId: string): Promise<void> {
    try {
      const cinemas = await this.getCinemas(cityId);

      if (cinemas.length === 0) {
        await this.sendMessage(
          chatId,
          "❌ متأسفانه در این شهر سینمایی یافت نشد."
        );
        return;
      }

      // Send cinema list with individual messages for each cinema
      for (const cinema of cinemas) {
        const message = `🎬 ${cinema.title}\n📍 ${cinema.address}\n⭐ امتیاز: ${
          cinema.rateStar
        }/5 (${cinema.rateStarCount} نظر)\n${
          cinema.note ? `📝 ${cinema.note}` : ""
        }`;

        const keyboard = this.createInlineKeyboard([
          [
            {
              text: "🔗 مشاهده در سایت",
              url: `https://gisheh7.ir/cinema/${cinema.id}/`,
            },
          ],
        ]);

        // Send photo if available
        if (cinema.thumbnail) {
          await this.sendPhoto(chatId, cinema.thumbnail, message, {
            reply_markup: keyboard,
          });
        } else {
          await this.sendMessage(chatId, message, {
            reply_markup: keyboard,
          });
        }
      }

      // Send navigation buttons
      const navKeyboard = this.createInlineKeyboard([
        [{ text: "🔙 بازگشت به شهرها", callback_data: "menu_cities" }],
        [{ text: "🏠 منوی اصلی", callback_data: "back_main" }],
      ]);

      await this.sendMessage(
        chatId,
        `📋 مجموعاً ${cinemas.length} سینما یافت شد`,
        {
          reply_markup: navKeyboard,
        }
      );
    } catch (error) {
      await this.sendMessage(
        chatId,
        "❌ خطا در دریافت لیست سینماها. لطفاً دوباره تلاش کنید."
      );
    }
  }
  async showActors(chatId: number, movieId: any): Promise<void> {
    try {
      const actors = await this.getMovieDetails(movieId);
      for (const obj of actors.allActors) {
        await this.sendPhoto(chatId, obj.avatar, obj?.name);
      }
    } catch (error) {
      await this.sendMessage(
        chatId,
        "متاسفانه یه مشکلی توی لیست بازیگرها پیش آمده"
      );
    }
  }
  async showDescription(chatId: number, movieId: any): Promise<void> {
    try {
      const movieDetails = await this.getMovieDetails(movieId);
      this.sendMessage(chatId, movieDetails.description);
    } catch (error) {
      await this.sendMessage(
        chatId,
        "متاسفانه یه مشکلی توی لیست بازیگرها پیش آمده"
      );
    }
  }

  async showMovies(chatId: number): Promise<void> {
    try {
      const movies = await this.getMovies();

      if (movies.length === 0) {
        await this.sendMessage(
          chatId,
          "❌ متأسفانه در حال حاضر فیلمی در حال اکران نیست."
        );
        return;
      }

      // Send movie list with individual messages for each movie
      for (const movie of movies) {
        const message = `🎭 ${movie.title}\n`;

        // const keyboard = this.createInlineKeyboard([
        //   [{ text: '🔗 مشاهده در سایت', url: `https://gisheh7.ir/event/${movie.id}/` }]
        // ]);
        const keyboard = this.createInlineKeyboard([
          [
            {
              text: "مشاهده بازیگران ",
              callback_data: `movie_${movie.id}`,
            },
            {
              text: "درباره فیلم",
              callback_data: `movieDescription_${movie.id}`,
            },
          ],
        ]);

        // Send photo if available
        if (movie.thumbnail) {
          await this.sendPhoto(chatId, movie.thumbnail, message, {
            reply_markup: keyboard,
          });
        } else {
          await this.sendMessage(chatId, message, {
            reply_markup: keyboard,
          });
        }
      }

      // Send navigation buttons
      const navKeyboard = this.createInlineKeyboard([
        [{ text: "🔙 بازگشت به منوی اصلی", callback_data: "back_main" }],
      ]);

      await this.sendMessage(
        chatId,
        `📋 مجموعاً ${movies.length} فیلم در حال اکران  وجود دارد`,
        {
          reply_markup: navKeyboard,
        }
      );
    } catch (error) {
      await this.sendMessage(chatId, "❌خطا در دریافت لیست کامل فیلم ها ");
    }
  }

  async showHelp(chatId: number): Promise<void> {
    const helpText = `ℹ️ راهنمای کامل استفاده از ربات گیشه ۷

🎪 سینماها:
• برای مشاهده لیست سینماها، ابتدا شهر خود را انتخاب کنید
• اطلاعات کامل شامل آدرس و امتیاز سینماها نمایش داده می‌شود
• با کلیک بر روی "مشاهده در سایت" به صفحه سینما در وب‌سایت منتقل می‌شوید

🎬 فیلم‌ها:
• لیست کامل فیلم‌های در حال اکران نمایش داده می‌شود
• تصاویر و اطلاعات فیلم‌ها قابل مشاهده است
• با کلیک بر روی "مشاهده در سایت" به صفحه فیلم در وب‌سایت منتقل می‌شوید

🏙️ شهرها:
• لیست کامل شهرهای دارای سینما نمایش داده می‌شود
• پس از انتخاب شهر، سینماهای آن شهر نمایش داده می‌شود

🔧 دستورات مفید:
• /start - شروع مجدد ربات
• /menu - نمایش منوی اصلی
• /help - نمایش این راهنما

🌐 برای تجربه کامل‌تر از وب‌سایت گیشه ۷ دیدن کنید:
https://gisheh7.ir`;

    const keyboard = this.createInlineKeyboard([
      [{ text: "🌐 وب‌سایت گیشه ۷", url: "https://gisheh7.ir" }],
      [{ text: "🔙 بازگشت", callback_data: "back_main" }],
    ]);

    await this.sendMessage(chatId, helpText, {
      reply_markup: keyboard,
    });
  }

  async handleCallbackQuery(callbackQuery: any): Promise<void> {
    const data = callbackQuery.data;
    const chatId = callbackQuery.message.chat.id;
    const messageId = callbackQuery.message.message_id;
    const userId = callbackQuery.from.id;

    // Answer the callback query first
    await this.answerCallbackQuery(callbackQuery.id);

    // Handle different callback data
    if (data === "back_main") {
      this.updateUserSession(userId, { currentMenu: "main" });
      await this.showMainMenu(chatId);
      // await this.editMessageText(
      //   chatId,
      //   messageId,
      //   "🎬 به گیشه ۷ خوش آمدید!\n\nلطفاً یکی از گزینه‌های زیر را انتخاب کنید:",
      //   {
      //     reply_markup: this.createInlineKeyboard([
      //       [
      //         { text: "🎪 سینماها", callback_data: "menu_cinemas" },
      //         { text: "🎬 فیلم‌ها", callback_data: "menu_movies" },
      //       ],
      //       [{ text: "ℹ️ راهنما", callback_data: "menu_help" }],
      //     ]),
      //   }
      // );
    } else if (data === "back_login") {
      this.updateUserSession(userId, { currentMenu: "login" });
      await this.showLoginMenu(chatId);
    } else if (data === "menu_login") {
      this.updateUserSession(userId, { currentMenu: "login" });
      await this.showLoginMenu(chatId);
    } else if (data === "logout") {
      this.updateUserSession(userId, { loginState: undefined });
      await this.showMainMenu(chatId);
    } else if (data === "menu_cinemas") {
      this.updateUserSession(userId, { currentMenu: "cities" });
      await this.showCitiesMenu(chatId);
    } else if (data === "menu_movies") {
      this.updateUserSession(userId, { currentMenu: "movies" });
      await this.showMovies(chatId);
    } else if (data === "menu_cities") {
      this.updateUserSession(userId, { currentMenu: "cities" });
      await this.showCitiesMenu(chatId);
    } else if (data === "menu_help") {
      await this.showHelp(chatId);
    } else if (data.startsWith("city_")) {
      const cityId = data.replace("city_", "");
      this.updateUserSession(userId, { selectedCityId: cityId });
      await this.showCinemas(chatId, cityId);
    } else if (data.startsWith("movie_")) {
      const movieId = data.replace("movie_", "");
      await this.showActors(chatId, movieId);
    } else if (data.startsWith("movieDescription_")) {
      const movieId = data.replace("movieDescription_", "");
      await this.showDescription(chatId, movieId);
    }
  }

  // Start polling for updates
  async startPolling(): Promise<void> {
    if (this.isPolling) {
      console.log("Bot is already polling");
      return;
    }

    this.isPolling = true;
    console.log("Starting bot polling...");

    while (this.isPolling) {
      try {
        const updates = await this.getUpdates(this.lastUpdateId + 1);
        for (const update of updates) {
          this.lastUpdateId = update.update_id;

          if (update.message) {
            await this.handleMessage(update.message);
          } else if (update.callback_query) {
            await this.handleCallbackQuery(update.callback_query);
          }
        }

        // Small delay between requests
        await new Promise((resolve) => setTimeout(resolve, 1000));
      } catch (error) {
        console.error("Polling error:", error);
        // Wait before retrying
        await new Promise((resolve) => setTimeout(resolve, 5000));
      }
    }
  }

  // Handle incoming messages
  async handleMessage(message: BaleMessage): Promise<void> {
   if (!message.text) return;

    const chatId = message.chat.id;
    const text = message.text.trim();
    const userId = message.from?.id;

    if (!userId) return;

    console.log(`Received message from ${userId}: ${text}`);

    const session = this.getUserSession(userId);
    if (session.currentMenu === "login") {
      // First step - phone number entry
      if (!session.loginState?.phone) {
        const phoneRegex = /^(\+98|0)?9\d{9}$/;
        if (phoneRegex.test(text)) {
          const phone = text.startsWith('0') ? text : `0${text}`;
          
          // Generate and send OTP
          const otpSent = await this.generateOTP(phone);
          if (otpSent) {
            this.updateUserSession(userId, {
              loginState: {
                phone,
                loginAttempts: 0,
                otpGeneratedAt: Date.now(),
                token: undefined
              },
              currentMenu: "otp_entry"
            });
            await this.showOTPEntry(chatId, phone);
          } else {
            await this.sendMessage(chatId, "❌ خطا در ارسال کد تأیید. لطفاً دوباره تلاش کنید.");
          }
        } else {
          await this.sendMessage(chatId, "❌ شماره موبایل وارد شده معتبر نیست. لطفاً شماره موبایل خود را به درستی وارد کنید (مثال: 09123456789)");
        }
      }
      return;
    } else if (session.currentMenu === "otp_entry" && session.loginState?.phone) {
      // Second step - OTP verification
      const otpRegex = /^\d{4}$/;
      if (otpRegex.test(text)) {
        // Check if OTP is expired
        const otpGeneratedAt = session.loginState.otpGeneratedAt || 0;
        const otpExpiryTime = otpGeneratedAt + (this.OTP_EXPIRY_MINUTES * 60 * 1000);
        
        if (Date.now() > otpExpiryTime) {
          await this.sendMessage(chatId, "❌ کد تأیید منقضی شده است. لطفاً دوباره درخواست کد دهید.");
          this.updateUserSession(userId, {
            currentMenu: "login",
            loginState: {
              ...session.loginState,
              phone: undefined,
              otpGeneratedAt: undefined
            }
          });
          await this.showLoginMenu(chatId);
          return;
        }

        // Verify OTP
        const token = await this.verifyOTP(session.loginState.phone, text);
        if (token) {
          this.updateUserSession(userId, {
            loginState: {
              ...session.loginState,
              token,
              otp: text
            },
            currentMenu: "main"
          });
          await this.showLoggedInMenu(chatId);
        } else {
          const attempts = (session.loginState.loginAttempts || 0) + 1;
          if (attempts >= this.MAX_LOGIN_ATTEMPTS) {
            await this.sendMessage(chatId, "❌ تعداد دفعات تلاش شما بیش از حد مجاز است. لطفاً دوباره درخواست کد دهید.");
            this.updateUserSession(userId, {
              currentMenu: "login",
              loginState: {
                ...session.loginState,
                phone: undefined,
                otpGeneratedAt: undefined,
                loginAttempts: 0
              }
            });
            await this.showLoginMenu(chatId);
          } else {
            this.updateUserSession(userId, {
              loginState: {
                ...session.loginState,
                loginAttempts: attempts
              }
            });
            await this.sendMessage(chatId, `❌ کد تأیید نامعتبر است. شما ${this.MAX_LOGIN_ATTEMPTS - attempts} تلاش باقی مانده دارید.`);
          }
        }
      } else {
        await this.sendMessage(chatId, "❌ کد تأیید باید یک عدد ۴ رقمی باشد. لطفاً دوباره وارد کنید.");
      }
      return;
    }

    // Handle commands - always show main menu for these commands
    if (
      text.startsWith("/start") ||
      text === "شروع" ||
      text === "منوی اصلی" ||
      text === "/menu"
    ) {
      // Clear any existing session
      this.userSessions.delete(userId);
      this.updateUserSession(userId, { currentMenu: "main" });
      await this.showMainMenu(chatId);
    } else if (text.startsWith("/help") || text === "راهنما") {
      await this.showHelp(chatId);
    } else if (text.startsWith("/login") || text === "ورود") {
      this.updateUserSession(userId, { currentMenu: "login" });
      await this.showLoginMenu(chatId);
    } else if (text.startsWith("/logout") || text === "خروج") {
      this.updateUserSession(userId, { loginState: undefined });
      await this.showMainMenu(chatId);
    } else {
      // For any other message, show the main menu with a friendly response
      await this.showMainMenu(chatId);
    }
    
  }
   async makeAuthenticatedRequest(url: string, data?: any): Promise<any> {
    /* you'll need to pass user ID to the getUserSession input */
    const session = this.getUserSession(4515211);
    if (!session.loginState?.token) {
      throw new Error("User is not authenticated");
    }

    try {
      const response = await axios.get(url, {
        headers: {
          Authorization: `Bearer ${session.loginState.token}`,
          // ... other headers ...
        },
        data
      });
      return response.data;
    } catch (error) {
      console.error("Authenticated request failed:", error);
      throw error;
    }
  }

  

  

  // Stop polling
  stopPolling(): void {
    this.isPolling = false;
    console.log("Stopped polling");
  }
}

// Main function to run the bot
async function main() {
  const bot = new BaleBot("330587156:Ld9L3teZIyMNN31P4uHVuMDxZ3vdhS8NAJqNikam");

  try {
    // Get bot info
    const botInfo = await bot.getMe();
    console.log("Bot info:", botInfo);

    // Start polling for updates
    await bot.startPolling();
  } catch (error) {
    console.error("Bot error:", error);
  }
}

// Handle graceful shutdown
process.on("SIGINT", () => {
  console.log("Received SIGINT. Shutting down gracefully...");
  process.exit(0);
});

process.on("SIGTERM", () => {
  console.log("Received SIGTERM. Shutting down gracefully...");
  process.exit(0);
});

// Run the bot
main().catch(console.error);

export { BaleBot, BaleUser, BaleMessage, BaleUpdate, SendMessageOptions };
