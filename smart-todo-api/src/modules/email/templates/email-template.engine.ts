import { Injectable } from '@nestjs/common';

export interface BaseLayoutOptions {
  title: string;
  preheader?: string;
  content: string;
}

export interface CardHeaderOptions {
  title: string;
  subtitle?: string;
  iconSymbol: string;
  iconTone?: 'primary' | 'success' | 'warning';
}

export interface CtaButtonOptions {
  text: string;
  url: string;
  secondaryNote?: string;
}

export interface AlertBoxOptions {
  text: string;
  type?: 'info' | 'warning';
}

/**
 * Design tokens derived from the Smart Todo web application (`styles.css`).
 * Cards, badges, and alerts use sharp corners (border-radius: 0) with flat 1px
 * borders, while CTA buttons use 12px rounded corners to match the in-app buttons.
 */
export const EMAIL_THEME = {
  background: '#f8f9fc',
  card: '#ffffff',
  border: '#e0e2eb',
  foreground: '#0e122f',
  bodyText: '#333754',
  muted: '#f0f1f4',
  mutedForeground: '#676a7e',
  primary: '#293385',
  primaryForeground: '#ffffff',
  primaryTint: '#eaebf3',
  successTint: '#ecfdf5',
  successForeground: '#059669',
  warningBg: '#fffbeb',
  warningBorder: '#f5d08a',
  warningAccent: '#d97706',
  warningText: '#92400e',
} as const;

@Injectable()
export class EmailTemplateEngine {
  /**
   * Escapes untrusted user strings to prevent HTML/XSS injection in email clients.
   */
  escapeHtml(unsafe: string): string {
    if (!unsafe) return '';
    return unsafe
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  /**
   * Renders the bulletproof responsive HTML email frame aligned with Smart Todo design tokens.
   */
  renderBaseLayout(options: BaseLayoutOptions): string {
    const escapedTitle = this.escapeHtml(options.title);
    const preheaderHtml = options.preheader
      ? `<span style="display:none;font-size:0px;line-height:0px;max-height:0px;max-width:0px;opacity:0;overflow:hidden;mso-hide:all;">${this.escapeHtml(options.preheader)}</span>`
      : '';

    return `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapedTitle}</title>
  <!--[if mso]>
  <style type="text/css">
    body, table, td { font-family: Arial, Helvetica, sans-serif !important; }
  </style>
  <![endif]-->
  <style type="text/css">
    body { margin: 0; padding: 0; background-color: ${EMAIL_THEME.background}; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: ${EMAIL_THEME.foreground}; -webkit-font-smoothing: antialiased; }
    table { border-collapse: separate; mso-table-lspace: 0pt; mso-table-rspace: 0pt; }
    img { border: 0; outline: none; text-decoration: none; -ms-interpolation-mode: bicubic; }
    a { color: ${EMAIL_THEME.primary}; text-decoration: none; }
    .email-container { max-width: 600px; margin: 0 auto; width: 100%; }
    .content-card { background-color: ${EMAIL_THEME.card}; border: 1px solid ${EMAIL_THEME.border}; border-radius: 0; padding: 32px; }
    @media only screen and (max-width: 620px) {
      .content-card { padding: 24px 20px !important; }
      .email-container { width: 100% !important; }
    }
  </style>
</head>
<body style="margin: 0; padding: 0; background-color: ${EMAIL_THEME.background}; color: ${EMAIL_THEME.foreground};">
  ${preheaderHtml}
  <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: ${EMAIL_THEME.background}; padding: 32px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" border="0" cellpadding="0" cellspacing="0" class="email-container" width="600">
          <!-- Brand Header -->
          <tr>
            <td align="left" style="padding-bottom: 20px;">
              <table role="presentation" border="0" cellpadding="0" cellspacing="0">
                <tr>
                  <td align="center" valign="middle" width="36" height="36" bgcolor="${EMAIL_THEME.primary}" style="width: 36px; height: 36px; background-color: ${EMAIL_THEME.primary}; color: ${EMAIL_THEME.primaryForeground}; font-size: 16px; line-height: 36px; text-align: center; border-radius: 0;">
                    &#10022;
                  </td>
                  <td align="left" valign="middle" style="padding-left: 12px;">
                    <span style="display: block; font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.22em; color: ${EMAIL_THEME.foreground}; line-height: 15px;">Smart Todo</span>
                    <span style="display: block; font-size: 12px; color: ${EMAIL_THEME.mutedForeground}; line-height: 16px; margin-top: 2px;">Your tasks, orchestrated by agents.</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Main Content Card -->
          <tr>
            <td class="content-card" align="left" style="background-color: ${EMAIL_THEME.card}; border: 1px solid ${EMAIL_THEME.border}; border-radius: 0; padding: 32px;">
              ${options.content}
            </td>
          </tr>

          <!-- Security Disclaimer & Footer -->
          <tr>
            <td align="left" style="padding-top: 20px; font-size: 12px; line-height: 18px; color: ${EMAIL_THEME.mutedForeground};">
              <p style="margin: 0 0 6px 0;">This is an automated security transmission from <strong style="color: ${EMAIL_THEME.foreground};">Smart Todo</strong>.</p>
              <p style="margin: 0 0 6px 0;">If you did not initiate this request, please disregard this email or contact support.</p>
              <p style="margin: 0;">&copy; ${new Date().getFullYear()} Smart Todo. All rights reserved.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
  }

  /**
   * Renders the signature Smart Todo card header with a sharp 36x36 square icon badge,
   * title, and subtitle matching the Profile, Settings, and Auth cards.
   */
  renderCardHeader(options: CardHeaderOptions): string {
    const escapedTitle = this.escapeHtml(options.title);
    const subtitleHtml = options.subtitle
      ? `<p style="margin: 2px 0 0 0; font-size: 12px; color: ${EMAIL_THEME.mutedForeground}; line-height: 18px;">${this.escapeHtml(options.subtitle)}</p>`
      : '';

    let badgeBg: string = EMAIL_THEME.primaryTint;
    let badgeFg: string = EMAIL_THEME.primary;
    if (options.iconTone === 'success') {
      badgeBg = EMAIL_THEME.successTint;
      badgeFg = EMAIL_THEME.successForeground;
    } else if (options.iconTone === 'warning') {
      badgeBg = EMAIL_THEME.warningBg;
      badgeFg = EMAIL_THEME.warningAccent;
    }

    return `
      <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="margin-bottom: 24px; padding-bottom: 20px; border-bottom: 1px solid ${EMAIL_THEME.border};">
        <tr>
          <td align="center" valign="middle" width="36" height="36" bgcolor="${badgeBg}" style="width: 36px; height: 36px; background-color: ${badgeBg}; color: ${badgeFg}; font-size: 16px; font-weight: 600; line-height: 36px; text-align: center; border-radius: 0;">
            ${options.iconSymbol}
          </td>
          <td align="left" valign="middle" style="padding-left: 12px;">
            <h1 style="margin: 0; font-size: 20px; font-weight: 600; color: ${EMAIL_THEME.foreground}; line-height: 26px; letter-spacing: -0.02em;">
              ${escapedTitle}
            </h1>
            ${subtitleHtml}
          </td>
        </tr>
      </table>`;
  }

  /**
   * Renders a responsive primary Call-To-Action (CTA) button aligned with Smart Todo primary tokens.
   */
  renderCtaButton(options: CtaButtonOptions): string {
    const escapedText = this.escapeHtml(options.text);
    const escapedUrl = this.escapeHtml(options.url);

    const secondaryHtml = options.secondaryNote
      ? `<div style="margin-top: 20px; padding: 12px 14px; background-color: ${EMAIL_THEME.background}; border: 1px solid ${EMAIL_THEME.border}; border-radius: 0; font-size: 12px; color: ${EMAIL_THEME.mutedForeground}; line-height: 18px; word-break: break-all;">
          <div style="margin-bottom: 4px;">${this.escapeHtml(options.secondaryNote)}</div>
          <a href="${escapedUrl}" target="_blank" style="color: ${EMAIL_THEME.primary}; text-decoration: underline;">${escapedUrl}</a>
         </div>`
      : '';

    return `
      <div style="margin: 24px 0;">
        <table role="presentation" border="0" cellpadding="0" cellspacing="0">
          <tr>
            <td align="center" bgcolor="${EMAIL_THEME.primary}" style="border-radius: 12px; background-color: ${EMAIL_THEME.primary};">
              <a href="${escapedUrl}" target="_blank" style="display: inline-block; padding: 12px 24px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size: 14px; font-weight: 600; color: ${EMAIL_THEME.primaryForeground}; text-decoration: none; border-radius: 12px; background-color: ${EMAIL_THEME.primary}; letter-spacing: -0.01em;">
                ${escapedText}
              </a>
            </td>
          </tr>
        </table>
        ${secondaryHtml}
      </div>`;
  }

  /**
   * Renders a styled 6-digit numeric OTP container for 2FA verification.
   */
  renderOtpChip(otp: string): string {
    const escapedOtp = this.escapeHtml(otp.trim());

    return `
      <div style="margin: 24px 0; text-align: center;">
        <div style="display: inline-block; background-color: ${EMAIL_THEME.muted}; border: 1px solid ${EMAIL_THEME.border}; border-radius: 0; padding: 16px 28px;">
          <span style="font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: 32px; font-weight: 700; letter-spacing: 0.35em; color: ${EMAIL_THEME.foreground}; display: block; margin-right: -0.35em;">
            ${escapedOtp}
          </span>
        </div>
      </div>`;
  }

  /**
   * Renders an informational or warning callout alert box with sharp corners and a left accent border.
   */
  renderAlertBox(options: AlertBoxOptions): string {
    const isWarning = options.type === 'warning';
    const bgColor = isWarning ? EMAIL_THEME.warningBg : EMAIL_THEME.background;
    const borderColor = isWarning ? EMAIL_THEME.warningBorder : EMAIL_THEME.border;
    const accentColor = isWarning ? EMAIL_THEME.warningAccent : EMAIL_THEME.primary;
    const textColor = isWarning ? EMAIL_THEME.warningText : EMAIL_THEME.bodyText;
    const escapedText = this.escapeHtml(options.text);

    return `
      <div style="margin: 20px 0; padding: 12px 16px; background-color: ${bgColor}; border: 1px solid ${borderColor}; border-left: 3px solid ${accentColor}; border-radius: 0; font-size: 13px; line-height: 20px; color: ${textColor};">
        ${escapedText}
      </div>`;
  }
}
