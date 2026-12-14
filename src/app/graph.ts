import { PublicClientApplication } from '@azure/msal-browser';
import { AppSettings, DraftEmail } from './model';
import { tr } from './i18n';

const GRAPH = 'https://graph.microsoft.com/v1.0';
const SCOPES = ['https://graph.microsoft.com/Mail.ReadWrite'];

export interface GraphCheck {
  configured: boolean;
  signedIn: boolean;
  account: string;
  mailbox: boolean;
  error: string;
}

export function graphRedirectUri(): string {
  return `${window.location.origin}/WebResources/ksga_EmailTemplateAuth.html`;
}

export class GraphOutlook {
  private app: PublicClientApplication | null = null;

  constructor(private readonly settings: AppSettings, private readonly loginHint: string) {}

  get configured(): boolean {
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(this.settings.graphClientId);
  }

  private async client(): Promise<PublicClientApplication> {
    if (!this.app) {
      const tenant = this.settings.graphTenantId || 'organizations';
      this.app = new PublicClientApplication({
        auth: { clientId: this.settings.graphClientId, authority: `https://login.microsoftonline.com/${tenant}`, redirectUri: graphRedirectUri(), navigateToLoginRequestUrl: false },
        cache: { cacheLocation: 'localStorage' },
      });
      await this.app.initialize();
    }
    return this.app;
  }

  async token(interactive: boolean): Promise<{ token: string; account: string }> {
    if (!this.configured) throw new Error(tr('L’identifiant de l’application Microsoft n’est pas renseigné dans les paramètres.'));
    const app = await this.client();
    const hint = this.loginHint.toLowerCase();
    const account = app.getAllAccounts().find((a) => a.username.toLowerCase() === hint) ?? app.getAllAccounts()[0];
    if (account) {
      try {
        const r = await app.acquireTokenSilent({ scopes: SCOPES, account });
        return { token: r.accessToken, account: r.account?.username ?? account.username };
      } catch {  }
    }
    if (this.settings.graphSignIn !== 'popup') try {
      const r = await app.ssoSilent({ scopes: SCOPES, loginHint: this.loginHint || undefined });
      return { token: r.accessToken, account: r.account?.username ?? this.loginHint };
    } catch {  }
    if (!interactive) throw new Error(tr('Connexion Microsoft requise.'));
    const r = await app.acquireTokenPopup({ scopes: SCOPES, loginHint: this.loginHint || undefined });
    return { token: r.accessToken, account: r.account?.username ?? this.loginHint };
  }

  private async call(token: string, path: string, init: RequestInit = {}): Promise<Response> {
    return fetch(`${GRAPH}${path}`, { ...init, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) } });
  }

  private async fail(res: Response): Promise<Error> {
    let detail = '';
    try { detail = (await res.json()).error?.message ?? ''; } catch {  }
    return new Error(detail || tr('Requête refusée ({0})', res.status));
  }

  async check(): Promise<GraphCheck> {
    const out: GraphCheck = { configured: this.configured, signedIn: false, account: '', mailbox: false, error: '' };
    if (!out.configured) return out;
    try {
      const t = await this.token(true);
      out.signedIn = true;
      out.account = t.account;
      const res = await this.call(t.token, '/me/mailFolders/drafts?$select=id');
      if (!res.ok) throw await this.fail(res);
      out.mailbox = true;
    } catch (e) {
      out.error = (e as Error).message;
    }
    return out;
  }

  async createDraft(mail: DraftEmail): Promise<{ id: string; webLink: string }> {
    const { token } = await this.token(true);
    const images: { cid: string; type: string; data: string }[] = [];
    const html = mail.html.replace(/(<img\b[^>]*?\ssrc=")data:([^;"]+);base64,([^"]+)(")/gi, (_m, a, type, data, b) => {
      const cid = `img${images.length + 1}@ksga`;
      images.push({ cid, type, data });
      return `${a}cid:${cid}${b}`;
    });
    const rec = (list: string[]) => list.map((address) => ({ emailAddress: { address } }));
    const res = await this.call(token, '/me/messages', {
      method: 'POST',
      body: JSON.stringify({ subject: mail.subject, body: { contentType: 'HTML', content: html }, toRecipients: rec(mail.to), ccRecipients: rec(mail.cc), bccRecipients: rec(mail.bcc) }),
    });
    if (!res.ok) throw await this.fail(res);
    const msg = await res.json();
    for (const img of images) {
      const a = await this.call(token, `/me/messages/${msg.id}/attachments`, {
        method: 'POST',
        body: JSON.stringify({ '@odata.type': '#microsoft.graph.fileAttachment', name: `${img.cid.split('@')[0]}.${img.type.split('/')[1] ?? 'png'}`, contentType: img.type, contentBytes: img.data, isInline: true, contentId: img.cid }),
      });
      if (!a.ok) throw await this.fail(a);
    }
    return { id: String(msg.id), webLink: String(msg.webLink ?? '') };
  }
}
