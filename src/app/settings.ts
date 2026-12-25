import { Component, computed, inject, signal } from '@angular/core';
import { GraphCheck, GraphOutlook, graphRedirectUri } from './graph';
import { AppSettings, DEFAULT_SETTINGS, Delivery, SelectorStyle, SignIn } from './model';
import { ButtonsEditor } from './buttons-editor';
import { Repository } from './repository';
import { LANGS, lang, setLang, tr } from './i18n';

const SELECTORS: { value: SelectorStyle; title: string; text: string }[] = [
  { value: 'advanced', title: 'Sélecteur avancé', text: 'Liste des templates par catégorie avec leur description, puis une étape de vérification (paramètres, destinataires, aperçu) avant la création.' },
  { value: 'simple', title: 'Sélecteur simple', text: 'Une petite fenêtre : un menu groupé par catégorie, puis les paramètres à saisir et le destinataire. Pas d’aperçu du message.' },
];

const DELIVERIES: { value: Delivery; title: string; text: string }[] = [
  { value: 'crm', title: 'E-mail du CRM', text: 'Crée une activité e-mail (table e-mail) liée à l’enregistrement, en brouillon : elle apparaît dans la chronologie et s’envoie depuis le CRM.' },
  { value: 'link', title: 'Lien Outlook', text: 'Ouvre un nouveau message Outlook sur le web (compte professionnel), déjà rempli avec le destinataire, l’objet et le texte. Aucune connexion ni application Microsoft Entra à configurer ; le corps est en texte brut.' },
  { value: 'graph', title: 'Brouillon Outlook', text: 'Crée le brouillon directement dans la boîte Outlook de l’utilisateur (Microsoft Graph) et l’ouvre dans Outlook. Demande l’inscription d’une application Microsoft Entra.' },
  { value: 'both', title: 'Les deux, au choix de l’utilisateur', text: 'Le sélecteur propose les deux boutons : « Créer l’e-mail » (CRM) et « Ouvrir dans Outlook ».' },
];

@Component({
  selector: 'app-root',
  imports: [ButtonsEditor],
  styles: [`
    :host { display: block; height: 100%; }
    .wrap { height: 100%; overflow: auto; background: #f4f6fb; color: #1b2030; font-family: "Segoe UI", sans-serif; }
    .top { display: flex; align-items: center; gap: 14px; padding: 14px 24px; background: #fff; border-bottom: 1px solid #dfe3eb; position: sticky; top: 0; z-index: 3; }
    h1 { font-size: 18px; margin: 0; flex: 1; }
    .page { max-width: 900px; margin: 0 auto; padding: 24px; display: flex; flex-direction: column; gap: 18px; }
    .page > * { flex-shrink: 0; }
    .card { background: #fff; border: 1px solid #dfe3eb; border-radius: 12px; padding: 20px 22px; display: flex; flex-direction: column; gap: 14px; }
    .card h2 { margin: 0; font-size: 16px; }
    .muted { color: #566074; font-size: 13px; line-height: 1.5; margin: 0; }
    label.f { display: flex; flex-direction: column; gap: 5px; font-size: 13px; font-weight: 600; color: #38415a; }
    input.t, select.t { height: 38px; padding: 0 12px; border: 1px solid #c9cfdb; border-radius: 8px; font: inherit; font-weight: 400; color: #1b2030; background: #fff; }
    input.t:focus, select.t:focus { outline: 2px solid #2748c9; outline-offset: 1px; }
    .row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
    .row input { flex: 1; min-width: 0; }
    .btn { height: 38px; padding: 0 18px; border-radius: 8px; border: 1px solid #c9cfdb; background: #fff; font: inherit; font-weight: 650; cursor: pointer; color: #1b2030; }
    .btn:hover:not(:disabled) { background: #f4f6fb; }
    .btn.primary { background: #2748c9; border-color: #2748c9; color: #fff; }
    .btn.primary:hover:not(:disabled) { background: #1f3aa6; }
    .btn.small { height: 30px; padding: 0 12px; font-size: 13px; }
    .btn.danger { color: #b3261e; }
    .btn:disabled { opacity: .5; cursor: default; }
    ol { margin: 0; padding-left: 20px; display: flex; flex-direction: column; gap: 6px; font-size: 13px; line-height: 1.5; color: #38415a; }
    .checks { display: flex; flex-direction: column; gap: 6px; }
    .check { display: flex; align-items: center; gap: 10px; font-size: 14px; }
    .check i { width: 22px; height: 22px; border-radius: 50%; display: inline-grid; place-items: center; font-style: normal; font-weight: 700; font-size: 13px; background: #dfe3eb; color: #566074; }
    .check.ok i { background: #e6f4ea; color: #1e6b3a; }
    .check.ko i { background: #fdecea; color: #b3261e; }
    .err { background: #fdecea; border: 1px solid #f3b5af; color: #8f1d12; border-radius: 8px; padding: 10px 12px; font-size: 13px; }
    .info { background: #eef3ff; border: 1px solid #c9d7ff; color: #1b3aa6; border-radius: 8px; padding: 10px 12px; font-size: 13px; }
    .ok-msg { color: #1e6b3a; font-size: 13px; font-weight: 600; }
    .opts { display: flex; flex-direction: column; gap: 8px; }
    .opt { display: flex; gap: 12px; align-items: flex-start; padding: 12px 14px; border: 1px solid #dfe3eb; border-radius: 10px; cursor: pointer; font-size: 14px; }
    .opt.on { border-color: #2748c9; background: #f3f6ff; }
    .opt input { margin-top: 3px; width: 17px; height: 17px; }
    .opt b { display: block; margin-bottom: 2px; }
    .toggle { display: flex; gap: 12px; align-items: flex-start; font-size: 14px; }
    .toggle input { width: 18px; height: 18px; margin-top: 2px; }
    .foot { display: flex; align-items: center; gap: 14px; position: sticky; bottom: 0; background: #f4f6fb; padding: 12px 0; z-index: 2; }
    .btable { display: flex; flex-direction: column; border: 1px solid #dfe3eb; border-radius: 10px; overflow: hidden; }
    .brow { display: grid; grid-template-columns: 34px minmax(0, 1.2fr) minmax(0, 1fr) minmax(0, 1fr) auto; gap: 12px; align-items: center; padding: 10px 14px; border-top: 1px solid #eef0f5; font-size: 13px; }
    .brow:first-child { border-top: 0; }
    .brow img { width: 28px; height: 28px; }
    .brow .sub { color: #566074; font-size: 12px; }
    .chip { display: inline-flex; align-items: center; height: 22px; padding: 0 9px; border-radius: 11px; background: #eef1f7; color: #38415a; font-size: 12px; font-weight: 600; cursor: default; }
    .chip.pick { cursor: pointer; border: 0; font: inherit; font-size: 12px; font-weight: 600; background: #eef1f7; color: #38415a; height: 24px; }
    .chip.pick.on { background: #2748c9; color: #fff; }
    .icons { display: flex; gap: 8px; flex-wrap: wrap; }
    .icon { width: 64px; padding: 8px 4px 6px; border: 1px solid #dfe3eb; border-radius: 10px; background: #fff; cursor: pointer; display: flex; flex-direction: column; align-items: center; gap: 4px; font: inherit; font-size: 11px; color: #566074; }
    .icon img { width: 32px; height: 32px; }
    .icon.on { border-color: #2748c9; background: #f3f6ff; color: #1b3aa6; }
    .grid2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 12px; }
    .badge { font-size: 11px; font-weight: 700; padding: 1px 7px; border-radius: 5px; background: #fff4dc; color: #6b4200; }
  `],
  template: `
    <div class="wrap">
      <header class="top">
        <h1>{{ tr('Paramètres généraux') }}</h1>
        <select class="sel" style="height:30px;width:auto" [attr.aria-label]="tr('Langue')" (change)="setLang($any($event.target).value)">
          @for (l of langs; track l.code) { <option [value]="l.code" [selected]="lang() === l.code">{{ l.label }}</option> }
        </select>
      </header>
      @if (loading()) {
        <div class="page"><p class="muted">{{ tr('Chargement…') }}</p></div>
      } @else {
        <div class="page">
          <section class="card">
            <h2>{{ tr('Type de sélecteur') }}</h2>
            <p class="muted">{{ tr('Présentation de la fenêtre qui propose les templates à l’utilisateur.') }}</p>
            <div class="opts" role="radiogroup" [attr.aria-label]="tr('Type de sélecteur')">
              @for (o of selectors; track o.value) {
                <label class="opt" [class.on]="s().selector === o.value">
                  <input type="radio" name="selector" [checked]="s().selector === o.value" (change)="patch({ selector: o.value })" />
                  <span><b>{{ tr(o.title) }}</b><span class="muted">{{ tr(o.text) }}</span></span>
                </label>
              }
            </div>
          </section>

          <section class="card">
            <h2>{{ tr('Où créer l’e-mail') }}</h2>
            <p class="muted">{{ tr('Choix appliqué par le sélecteur de template pour toutes les tables.') }}</p>
            <div class="opts" role="radiogroup" [attr.aria-label]="tr('Où créer l’e-mail')">
              @for (d of deliveries; track d.value) {
                <label class="opt" [class.on]="s().delivery === d.value">
                  <input type="radio" name="delivery" [checked]="s().delivery === d.value" (change)="patch({ delivery: d.value })" />
                  <span><b>{{ tr(d.title) }}</b><span class="muted">{{ tr(d.text) }}</span></span>
                </label>
              }
            </div>
          </section>

          @if (s().delivery === 'graph' || s().delivery === 'both') {
            <section class="card">
              <h2>{{ tr('Outlook (Microsoft Graph)') }}</h2>
              <label class="f">{{ tr('Identifiant de l’application (client ID)') }}
                <input class="t" type="text" spellcheck="false" placeholder="00000000-0000-0000-0000-000000000000" [value]="s().graphClientId" (input)="patch({ graphClientId: $any($event.target).value })" />
              </label>
              <label class="f">{{ tr('Tenant') }}
                <input class="t" type="text" spellcheck="false" [value]="s().graphTenantId" (input)="patch({ graphTenantId: $any($event.target).value })" />
                <span class="muted" style="font-weight:400">{{ tr('Identifiant du tenant Microsoft Entra, ou « organizations » pour tout compte professionnel.') }}</span>
              </label>
              <div class="f" style="display:flex;flex-direction:column;gap:6px;font-size:13px;font-weight:600;color:#38415a">{{ tr('Connexion Microsoft') }}
                <div class="opts" role="radiogroup">
                  @for (m of signIns; track m.value) {
                    <label class="opt" [class.on]="s().graphSignIn === m.value">
                      <input type="radio" name="signin" [checked]="s().graphSignIn === m.value" (change)="patch({ graphSignIn: m.value })" />
                      <span><b>{{ tr(m.title) }}</b><span class="muted" style="font-weight:400">{{ tr(m.text) }}</span></span>
                    </label>
                  }
                </div>
              </div>
              <label class="f">{{ tr('Adresse de retour à déclarer dans Microsoft Entra') }}
                <span class="row"><input class="t" type="text" readonly [value]="redirect" (focus)="$any($event.target).select()" /><button class="btn" (click)="copy()">{{ copied() ? tr('Copié') : tr('Copier') }}</button></span>
              </label>
              <div>
                <p class="muted" style="font-weight:600;margin-bottom:6px">{{ tr('À faire une seule fois dans le portail Microsoft Entra :') }}</p>
                <ol>
                  <li>{{ tr('Inscriptions d’applications › Nouvelle inscription, comptes de cet annuaire, plateforme « Application monopage (SPA) ».') }}</li>
                  <li>{{ tr('Ajouter l’adresse de retour ci-dessus comme URI de redirection.') }}</li>
                  <li>{{ tr('Autorisations d’API › Microsoft Graph › Déléguées : Mail.ReadWrite et User.Read ; accorder le consentement pour l’organisation.') }}</li>
                  <li>{{ tr('Copier l’identifiant d’application (client) ici, puis enregistrer et tester.') }}</li>
                </ol>
              </div>
              <div class="row">
                <button class="btn" [disabled]="testing() || !graphReady()" (click)="test()">{{ testing() ? tr('Test en cours…') : tr('Tester la connexion') }}</button>
                <span class="muted">{{ tr('Teste avec les valeurs saisies ci-dessus (sans enregistrer).') }}</span>
              </div>
              @if (check(); as c) {
                <div class="checks" role="status">
                  <div class="check" [class.ok]="c.configured" [class.ko]="!c.configured"><i>{{ c.configured ? '✓' : '✗' }}</i>{{ tr('Application renseignée') }}</div>
                  <div class="check" [class.ok]="c.signedIn" [class.ko]="c.configured && !c.signedIn"><i>{{ c.signedIn ? '✓' : c.configured ? '✗' : '•' }}</i>{{ tr('Connexion Microsoft') }}@if (c.account) { <span class="muted"> · {{ c.account }}</span> }</div>
                  <div class="check" [class.ok]="c.mailbox" [class.ko]="c.signedIn && !c.mailbox"><i>{{ c.mailbox ? '✓' : c.signedIn ? '✗' : '•' }}</i>{{ tr('Boîte Outlook accessible (droit d’écrire des brouillons)') }}</div>
                </div>
                @if (c.error) { <div class="err" role="alert" style="white-space:pre-line">{{ c.error }}</div> }
                @if (!c.error && c.steps.length) { <div class="muted" style="white-space:pre-line">{{ tr('Étapes silencieuses échouées avant la connexion :') }}
{{ c.steps.join('\n') }}</div> }
              }
            </section>
          }

          @if (s().delivery === 'crm' || s().delivery === 'both') {
          <section class="card">
            <h2>{{ tr('Envoi des e-mails') }}</h2>
            <label class="toggle">
              <input type="checkbox" [checked]="s().allowSend" (change)="patch({ allowSend: $any($event.target).checked })" />
              <span><strong>{{ tr('Autoriser l’envoi') }}</strong><br><span class="muted">{{ tr('Interrupteur général. Désactivé : les templates « Aperçu, création et envoi » ne créent que le brouillon. À laisser désactivé dans les environnements de développement et de test.') }}</span></span>
            </label>
          </section>
          }

          <div class="foot">
            <button class="btn primary" [disabled]="saving() || !dirty()" (click)="save()">{{ saving() ? tr('Enregistrement…') : tr('Enregistrer') }}</button>
            @if (saved()) { <span class="ok-msg" role="status">{{ tr('Enregistré.') }}</span> }
            @if (error()) { <span class="err" role="alert">{{ error() }}</span> }
          </div>

          <ks-buttons-editor />
        </div>
      }
    </div>
  `,
})
export class SettingsApp {
  protected readonly tr = tr;
  protected readonly lang = lang;
  protected readonly langs = LANGS;
  protected readonly setLang = setLang;
  protected readonly deliveries = DELIVERIES;
  protected readonly selectors = SELECTORS;
  protected readonly signIns: { value: SignIn; title: string; text: string }[] = [
    { value: 'sso', title: 'Authentification unique (SSO)', text: 'Connexion silencieuse avec la session Microsoft déjà ouverte par Dynamics ; une fenêtre ne s’ouvre que si Microsoft l’exige.' },
    { value: 'popup', title: 'Fenêtre de connexion', text: 'Affiche toujours la fenêtre de connexion Microsoft quand un jeton est nécessaire.' },
  ];
  private readonly repo = inject(Repository);

  readonly redirect = graphRedirectUri();
  readonly loading = signal(true);
  readonly s = signal<AppSettings>({ ...DEFAULT_SETTINGS });
  private readonly original = signal<AppSettings>({ ...DEFAULT_SETTINGS });
  readonly saving = signal(false);
  readonly saved = signal(false);
  readonly error = signal('');
  readonly testing = signal(false);
  readonly check = signal<GraphCheck | null>(null);
  readonly copied = signal(false);
  readonly dirty = computed(() => JSON.stringify(this.s()) !== JSON.stringify(this.original()));
  readonly graphReady = computed(() => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(this.s().graphClientId.trim()));

  constructor() {
    void this.repo.settings().then((v) => { this.s.set(v); this.original.set(v); }).catch((e) => this.error.set((e as Error).message)).finally(() => this.loading.set(false));
  }

  patch(p: Partial<AppSettings>): void {
    this.s.update((v) => ({ ...v, ...p }));
    this.saved.set(false);
  }

  async copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.redirect);
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 1800);
    } catch { }
  }

  async save(): Promise<void> {
    this.saving.set(true);
    this.error.set('');
    try {
      await this.repo.saveSettings(this.s());
      this.original.set(this.s());
      this.saved.set(true);
    } catch (e) {
      this.error.set(tr('Enregistrement refusé : {0}', (e as Error).message));
    } finally {
      this.saving.set(false);
    }
  }

  async test(): Promise<void> {
    this.testing.set(true);
    this.check.set(null);
    try {
      this.check.set(await new GraphOutlook(this.s(), () => this.repo.graphIdentity()).check());
    } finally {
      this.testing.set(false);
    }
  }

}
