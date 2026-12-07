# Paisa Split Karo Re

Split trip expenses with friends: multiple payers per expense, fewest-payments settle-up, UPI Pay buttons (Google Pay, PhonePe, Paytm, super.money), and view-only sharing.

## 1. Supabase (free database)
1. Create a project at https://supabase.com
2. SQL Editor > New query > paste `supabase/schema.sql` > Run
3. Project Settings > API: copy the **Project URL** and the **anon public key**

## 2. Run on your laptop (IntelliJ IDEA)
1. Open this folder in IntelliJ IDEA
2. Copy `.env.example` to `.env` and fill in the URL and anon key
3. In the terminal: `npm install` then `npm run dev`

## 3. Build the APK with GitHub (no Android Studio needed)
1. Create an empty repo on GitHub named `trip-split` (public, so anyone can download the app)
2. Repo > Settings > Secrets and variables > Actions > add two secrets: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`
3. Push this project:
```
git init
git add .
git commit -m "Paisa Split Karo Re"
git branch -M main
git remote add origin https://github.com/subodh0212/trip-split.git
git push -u origin main
```
4. The workflow builds the app and publishes it as a release. Anyone can download it from
   https://github.com/subodh0212/trip-split/releases/latest
5. On Android: open the APK and allow "install from unknown sources".

## How it works
- Everyone signs in with name + mobile number. No password, no codes.
- The trip owner adds friends by name + mobile number. A number can be added only once per trip (enforced by the database).
- A friend installs the app, signs in with the same number, and the trip appears. They see exactly what they owe and a Pay button (Google Pay, PhonePe, Paytm, super.money).
- Friends are view-only. Only the trip owner can add or delete expenses and friends.
- Important: there is no OTP, so the mobile number works like a password. Fine for a friends' app; for a public launch, add Supabase Phone Auth (needs an SMS provider).

## Payments and sounds
- After paying (via the Pay button), tap **I've paid**. That records the payment and updates everyone's balances.
- Sender hears `ghee` ("ghee khatam", 2 sec), or `aaa` (3 sec) if the amount is over Rs 100.
- Receiver hears `happy` (3 sec) the next time their open app syncs (every 5 sec).
- Put your mp3 files in `public/sounds/` as `happy.mp3`, `ghee.mp3`, `aaa.mp3` (see the README.txt there).

## Reminders
If a friend owes you, tap **Remind 😡** next to their name in "Your summary". It opens WhatsApp or SMS to their saved mobile number with: "paisa khatam hogaya hai mera jaldi bhej 😡" plus the amount and trip name.
