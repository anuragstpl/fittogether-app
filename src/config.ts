// Public settings. The publishable key is meant to ship inside apps: what each person may
// read or change is enforced by the database's row rules (see supabase/migrations).
export const SUPABASE_URL = "https://myxeshejmwzcrrgolxer.supabase.co";
export const SUPABASE_KEY = "sb_publishable_3TJoc_pJlyMhnll0vfWTEA_Rf51RbyK";

/** Web page that explains an invite code and links to the stores. */
export const JOIN_PAGE = "https://anuragstpl.github.io/fittogether/join/";
/** Where Google sign-in returns to (registered in Supabase Auth's redirect URLs). */
export const AUTH_REDIRECT = "fittogether://auth";

/** The Pro subscription in Google Play and the App Store. */
/** Pro goes on sale once the Play and App Store subscriptions are set up. Until then every
 *  feature is free for everyone (the database's is_pro() says the same). */
export const PRO_ON_SALE = false;
export const PRO_PRODUCT = "fittogether_pro";
export const PRO_PLANS = { yearly: "yearly", monthly: "monthly" } as const;
export const IOS_PRO_IDS = { yearly: "fittogether_pro_yearly", monthly: "fittogether_pro_monthly" } as const;

/** Sign-in options switched on once their provider is set up in Supabase. */
export const SIGN_IN = { google: false, apple: true, password: true };

export const FREE_LIMITS = { crews: 1, members: 5, historyDays: 30 };
export const PRO_LIMITS = { members: 20 };
