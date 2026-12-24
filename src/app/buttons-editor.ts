import { Component, computed, inject, signal } from '@angular/core';
import { AppInfo, ButtonInfo, TableInfo } from './model';
import { Repository } from './repository';
import { ButtonDialog } from './button-dialog';
import { tr } from './i18n';

@Component({
  selector: 'ks-buttons-editor',
  imports: [ButtonDialog],
  styles: [`
    :host { display: block; }
    .card { background: #fff; border: 1px solid #dfe3eb; border-radius: 12px; padding: 20px 22px; display: flex; flex-direction: column; gap: 14px; }
    h2 { margin: 0; font-size: 16px; }
    .muted { color: #566074; font-size: 13px; line-height: 1.5; margin: 0; }
    .row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
    .btn { height: 38px; padding: 0 18px; border-radius: 8px; border: 1px solid #c9cfdb; background: #fff; font: inherit; font-weight: 650; cursor: pointer; color: #1b2030; }
    .btn:hover:not(:disabled) { background: #f4f6fb; }
    .btn.primary { background: #2748c9; border-color: #2748c9; color: #fff; }
    .btn.primary:hover:not(:disabled) { background: #1f3aa6; }
    .btn.small { height: 30px; padding: 0 12px; font-size: 13px; }
    .btn.danger { color: #b3261e; }
    .btn:disabled { opacity: .5; cursor: default; }
    .err { background: #fdecea; border: 1px solid #f3b5af; color: #8f1d12; border-radius: 8px; padding: 10px 12px; font-size: 13px; }
    .info { background: #eef3ff; border: 1px solid #c9d7ff; color: #1b3aa6; border-radius: 8px; padding: 10px 12px; font-size: 13px; }
    .btable { display: flex; flex-direction: column; border: 1px solid #dfe3eb; border-radius: 10px; overflow: hidden; }
    .brow { display: grid; grid-template-columns: 34px minmax(0, 1.2fr) minmax(0, 1fr) minmax(0, 1fr) auto; gap: 12px; align-items: center; padding: 10px 14px; border-top: 1px solid #eef0f5; font-size: 13px; }
    .brow:first-child { border-top: 0; }
    .brow img { width: 28px; height: 28px; object-fit: contain; }
    .sub { color: #566074; font-size: 12px; }
    .tag { display: inline-flex; align-items: center; height: 22px; padding: 0 9px; border-radius: 11px; background: #eef1f7; color: #38415a; font-size: 12px; font-weight: 600; margin-right: 4px; }
    .acts { display: flex; gap: 6px; }
  `],
  template: `
    <section class="card">
      <h2>{{ tr('Boutons « Email template »') }}</h2>
      <p class="muted">{{ tr('Un bouton dans la barre de commandes du formulaire d’une table, pour une application. Il ouvre le sélecteur sur l’enregistrement affiché. Seules les tables qui ont des templates sont proposées.') }}</p>
      @if (error()) { <div class="err" role="alert">{{ error() }}</div> }

      @if (buttons().length) {
        <div class="btable">
          @for (b of buttons(); track b.id) {
            <div class="brow">
              <img [src]="iconUrl(b.icon)" alt="" />
              <span><b>{{ b.label }}</b><br><span class="sub">{{ tableLabel(b.table) }}</span></span>
              <span>{{ b.appName }}</span>
              <span>@for (c of b.categories; track c) { <span class="tag">{{ c }}</span> } @empty { <span class="sub">{{ tr('Tous les tags') }}</span> }@if (b.templateId) { <br><span class="sub">{{ b.action === 'send' ? tr('Template imposé : envoi direct') : b.action === 'open' ? tr('Template imposé : e-mail créé et ouvert') : tr('Template imposé : sélecteur') }}</span> }@if (b.ruleFunction) { <br><span class="sub">{{ tr('Règle') }} : {{ b.ruleFunction }}</span> }</span>
              <span class="acts">
                <button class="btn small" [disabled]="busy()" (click)="open(b)">{{ tr('Modifier') }}</button>
                <button class="btn small danger" [disabled]="busy()" (click)="remove(b)">{{ tr('Retirer') }}</button>
              </span>
            </div>
          }
        </div>
      } @else {
        <p class="muted">{{ tr('Aucun bouton pour le moment.') }}</p>
      }

      <div class="row">
        <button class="btn primary" [disabled]="busy()" (click)="open(null)">{{ busy() ? tr('Publication en cours…') : tr('Ajouter un bouton') }}</button>
        @if (note()) { <span class="info" role="status">{{ note() }}</span> }
      </div>
    </section>

    @if (dialog(); as d) {
      <ks-button-dialog [edit]="d.edit" [tables]="tables()" [apps]="apps()" [tableNames]="tableNames()" (saved)="saved($event)" (cancel)="dialog.set(null)" />
    }
  `,
})
export class ButtonsEditor {
  protected readonly tr = tr;
  private readonly repo = inject(Repository);

  readonly buttons = signal<ButtonInfo[]>([]);
  readonly allTables = signal<TableInfo[]>([]);
  private readonly counts = signal<{ name: string; count: number }[]>([]);
  readonly apps = signal<AppInfo[]>([]);
  readonly error = signal('');
  readonly note = signal('');
  readonly busy = signal(false);
  readonly dialog = signal<{ edit: ButtonInfo | null } | null>(null);

  readonly tables = computed(() => this.counts().map((c) => ({ name: c.name, count: c.count, label: this.allTables().find((t) => t.name === c.name)?.label ?? c.name })).sort((a, b) => a.label.localeCompare(b.label)));
  readonly tableNames = computed(() => Object.fromEntries(this.allTables().map((t) => [t.name, t.label])));

  constructor() {
    void this.loadButtons();
    void this.repo.tables().then((t) => this.allTables.set(t)).catch(() => undefined);
    void this.repo.templateTables().then((c) => this.counts.set(c)).catch((e) => this.error.set((e as Error).message));
    void this.repo.apps().then((a) => this.apps.set(a)).catch(() => undefined);
  }

  iconUrl(file: string): string { return `/WebResources/${file}`; }
  tableLabel(name: string): string { return this.tableNames()[name] ?? name; }

  open(edit: ButtonInfo | null): void {
    this.note.set('');
    this.dialog.set({ edit });
  }

  async saved(message: string): Promise<void> {
    this.dialog.set(null);
    await this.loadButtons();
    this.note.set(`${message} ${tr('Pour le voir : rechargez l’application, ouvrez un enregistrement de cette table et regardez la barre d’outils du formulaire.')}`);
  }

  private async loadButtons(): Promise<void> {
    try {
      this.buttons.set(await this.repo.buttons());
    } catch (e) {
      this.error.set((e as Error).message);
    }
  }

  async remove(b: ButtonInfo): Promise<void> {
    this.busy.set(true);
    this.error.set('');
    this.note.set('');
    try {
      await this.repo.removeButton(b.id);
      await this.loadButtons();
      await this.repo.publishButtons();
      this.note.set(`${tr('Bouton retiré.')} ${tr('Pour le voir : rechargez l’application, ouvrez un enregistrement de cette table et regardez la barre d’outils du formulaire.')}`);
    } catch (e) {
      this.error.set(tr('Action impossible : {0}', (e as Error).message));
    } finally {
      this.busy.set(false);
    }
  }
}
