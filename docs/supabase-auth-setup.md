# ASIKKO — Supabase Auth setup (email-link verification)

The app now uses **email-link verification** (no OTP). A few settings live in the
Supabase dashboard, not in code. Do these once.

## 1. Fix the "localhost" redirect

Supabase builds the verification link from your project's **Site URL** and only
allows redirects on an allow-list. If Site URL is `http://localhost:3000`, every
confirmation link points at localhost.

**Dashboard → Authentication → URL Configuration**
- **Site URL:** `https://asikko.com` (your production domain)
- **Redirect URLs** (add all you use):
  - `https://asikko.com/auth/callback`
  - `https://<your-vercel-preview>.vercel.app/auth/callback`
  - `http://localhost:3000/auth/callback` (local dev only)

The app already requests `emailRedirectTo = <current-origin>/auth/callback`, so once
the production URL is the Site URL + allow-listed, links resolve to the real domain.

## 2. Brand the email (subject + body) — Confirm signup (6-digit code)

**Dashboard → Authentication → Emails → Templates → "Confirm Signup"** — replace
the body with the HTML below. Keep BOTH tokens: `{{ .Token }}` is the 6-digit
code the /verify page asks for; `{{ .ConfirmationURL }}` stays as the button
fallback for users who prefer clicking.

**Subject:** `Your ASIKKO verification code`

```html
<!DOCTYPE html>
<html lang="en">
<body style="margin:0;padding:0;background:#F5F0E8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#F5F0E8;padding:40px 16px;">
    <tr><td align="center">
      <table width="100%" style="max-width:520px;background:#ffffff;border:1px solid #E0DAD0;border-radius:20px;overflow:hidden;">
        <!-- Header (ASIKKO on black) -->
        <tr><td style="background:#0D0D0D;padding:28px 40px;text-align:center;">
          <div style="font-size:30px;font-weight:800;letter-spacing:-0.5px;">
            <span style="color:#F5F0E8;">ASI</span><span style="color:#FF3D1F;">KK</span><span style="color:#F5F0E8;">O</span>
          </div>
          <p style="color:rgba(245,240,232,0.6);font-size:12px;margin:8px 0 0;letter-spacing:0.4px;">The right time for every event.</p>
        </td></tr>
        <!-- Body -->
        <tr><td style="padding:36px 40px 28px;text-align:center;">
          <h1 style="margin:0 0 12px;font-size:20px;font-weight:800;color:#0D0D0D;">Verify your email</h1>
          <p style="margin:0 0 24px;font-size:14px;line-height:1.7;color:#5C5852;">
            Welcome to ASIKKO. Enter this one-time code on the verification page to activate your account.
          </p>
          <!-- The 6-digit OTP -->
          <div style="margin:0 auto 24px;padding:18px 28px;display:inline-block;background:#FFF4EF;border:1px dashed #FF3D1F;border-radius:14px;">
            <span style="font-size:34px;font-weight:800;letter-spacing:10px;color:#FF3D1F;">{{ .Token }}</span>
          </div>
          <p style="margin:0 0 20px;font-size:13px;color:#7A7570;">Prefer to click instead? This also works:</p>
          <table cellpadding="0" cellspacing="0" style="margin:0 auto;"><tr><td align="center">
            <a href="{{ .ConfirmationURL }}" style="display:inline-block;padding:14px 32px;background:#FF3D1F;color:#ffffff;font-size:15px;font-weight:700;text-decoration:none;border-radius:12px;">
              Verify my email
            </a>
          </td></tr></table>
          <p style="margin:24px 0 0;font-size:12px;line-height:1.6;color:#7A7570;">
            If you didn't create an ASIKKO account, you can ignore this email.
          </p>
        </td></tr>
        <!-- Footer -->
        <tr><td style="background:#F7F5F1;border-top:1px solid #E0DAD0;padding:20px 40px;text-align:center;">
          <p style="margin:0;font-size:11px;color:#7A7570;">This code expires soon. For your security, never share it.</p>
        </td></tr>
      </table>
      <p style="margin:16px 0 0;font-size:10px;color:#A89F8F;text-transform:uppercase;letter-spacing:1px;">ASIKKO · Africa's Event Operating System</p>
    </td></tr>
  </table>
</body>
</html>
```

## 3. Sender name ("Supabase Auth" → "ASIKKO")

The **sender display name** can only be changed with a **custom SMTP** provider —
Supabase's built-in mailer always sends as `Supabase Auth`. When you add your
**Resend** keys:

**Dashboard → Project Settings → Authentication → SMTP Settings → Enable Custom SMTP**
- Host: `smtp.resend.com` · Port: `465` · User: `resend` · Password: `<RESEND_API_KEY>`
- **Sender name:** `ASIKKO`
- **Sender email:** `noreply@asikko.com` (must be a verified Resend domain)

Until then the email **content** is fully ASIKKO-branded (step 2); only the From
name shows Supabase's default.

## 4. (Recommended) keep "Confirm email" ON
**Authentication → Providers → Email → "Confirm email" = ON** so the link flow is enforced.

## 5. Reset-password email — Asikko branding + 6-digit OTP code

The forgot-password flow sends a **6-digit code** that the user types into the
page (plus the classic link as a fallback). Supabase generates both from the
**"Reset Password"** template — replace it so the mail reads ASIKKO, not
"Supabase Auth".

**Dashboard → Authentication → Emails → "Reset Password"**

**Subject:** `Your ASIKKO password reset code`

```html
<!DOCTYPE html>
<html lang="en">
<body style="margin:0;padding:0;background:#F5F0E8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#F5F0E8;padding:40px 16px;">
    <tr><td align="center">
      <table width="100%" style="max-width:520px;background:#ffffff;border:1px solid #E0DAD0;border-radius:20px;overflow:hidden;">
        <tr><td style="background:#0D0D0D;padding:28px 40px;text-align:center;">
          <div style="font-size:30px;font-weight:800;letter-spacing:-0.5px;">
            <span style="color:#F5F0E8;">ASI</span><span style="color:#FF3D1F;">KK</span><span style="color:#F5F0E8;">O</span>
          </div>
          <p style="color:rgba(245,240,232,0.6);font-size:12px;margin:8px 0 0;letter-spacing:0.4px;">The right time for every event.</p>
        </td></tr>
        <tr><td style="padding:36px 40px 28px;text-align:center;">
          <h1 style="margin:0 0 12px;font-size:20px;font-weight:800;color:#0D0D0D;">Reset your password</h1>
          <p style="margin:0 0 24px;font-size:14px;line-height:1.7;color:#5C5852;">
            Here's your one-time code. Enter it on the reset page to choose a new password.
          </p>
          <!-- The 6-digit OTP -->
          <div style="margin:0 auto 24px;padding:18px 28px;display:inline-block;background:#FFF4EF;border:1px dashed #FF3D1F;border-radius:14px;">
            <span style="font-size:34px;font-weight:800;letter-spacing:10px;color:#FF3D1F;">{{ .Token }}</span>
          </div>
          <p style="margin:0 0 20px;font-size:13px;color:#7A7570;">Prefer to click instead? This also works:</p>
          <table cellpadding="0" cellspacing="0" style="margin:0 auto;"><tr><td align="center">
            <a href="{{ .ConfirmationURL }}" style="display:inline-block;padding:14px 32px;background:#FF3D1F;color:#ffffff;font-size:15px;font-weight:700;text-decoration:none;border-radius:12px;">
              Choose a new password
            </a>
          </td></tr></table>
          <p style="margin:24px 0 0;font-size:12px;line-height:1.6;color:#7A7570;">
            Didn't request a reset? Ignore this email — your password stays unchanged.
          </p>
        </td></tr>
        <tr><td style="background:#F7F5F1;border-top:1px solid #E0DAD0;padding:20px 40px;text-align:center;">
          <p style="margin:0;font-size:11px;color:#7A7570;">This code expires soon. For your security, never share it.</p>
        </td></tr>
      </table>
      <p style="margin:16px 0 0;font-size:10px;color:#A89F8F;text-transform:uppercase;letter-spacing:1px;">ASIKKO · Africa's Event Operating System</p>
    </td></tr>
  </table>
</body>
</html>
```

**Important:** keep `{{ .Token }}` in the body — the app's "Enter your code"
step verifies exactly this value via `verifyOtp({ type: "recovery" })`. Keep
`{{ .ConfirmationURL }}` too so the emailed link remains a working fallback.

### Sender name ("Supabase Auth" → "ASIKKO") for ALL auth emails

Section 3 above covers this: enable **Custom SMTP via Resend**
(`smtp.resend.com`, sender `ASIKKO <noreply@asikko.com>`). That single setting
rebrands every auth email (signup, recovery, magic link) at once.

### Optional hardening

- **Authentication → Providers → Email → OTP expiry:** drop from the default to
  ~10 minutes for a tighter window.

