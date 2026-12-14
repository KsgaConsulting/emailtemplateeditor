import { Component, computed, inject, signal } from '@angular/core';
import { Icon } from './icon';
import { NAMED_STYLES } from './model';
import { Store } from './store';
import type { BorderCfg, TableLook } from './table-ops';
import { tr } from './i18n';

@Component({
  selector: 'ks-format-panel',
  imports: [Icon],
  template: `
    <div class="fmt-head">
      <span class="cap">{{ tr('Mise en forme') }}</span>
      <button class="ib" style="width:24px;height:24px" [attr.aria-label]="tr('Réduire le panneau Mise en forme')" [title]="tr('Réduire pour laisser plus de place au message')" (click)="store.setSide(null)">»</button>
    </div>
    <select class="sel" [attr.aria-label]="tr('Style de paragraphe')" (change)="block($event)">
      <option value="p">{{ tr('Paragraphe') }}</option><option value="h1">{{ tr('Titre 1') }}</option><option value="h2">{{ tr('Titre 2') }}</option><option value="h3">{{ tr('Titre 3') }}</option>
    </select>
    <select class="sel" [attr.aria-label]="tr('Style nommé')" [title]="tr('Applique d’un coup la mise en forme d’un style (taille, couleur, interligne…) au paragraphe')" (change)="applyNamed($event)">
      <option value="">{{ tr('Style…') }}</option>
      <optgroup [label]="tr('Styles prêts à l’emploi')">@for (n of namedBuiltin; track n) { <option [value]="'b:' + n">{{ tr(n) }}</option> }</optgroup>
      @if (customStyles().length) { <optgroup [label]="tr('Mes styles')">@for (n of customStyles(); track n) { <option [value]="'c:' + n">{{ n }}</option> }</optgroup> }
    </select>
    <select class="sel" [attr.aria-label]="tr('Police')" (change)="font($event)">
      <option value="">{{ tr('Police') }}</option>
      @for (f of fonts; track f) { <option [value]="f">{{ f }}</option> }
    </select>
    <select class="sel" [attr.aria-label]="tr('Taille')" (change)="size($event)">
      <option value="">{{ tr('Taille') }}</option>
      @for (s of sizes; track s.v) { <option [value]="s.v">{{ s.l }}</option> }
    </select>

    <div class="fmt-row">
      <input class="inp" type="number" min="8" max="96" [placeholder]="tr('px')" [attr.aria-label]="tr('Taille libre en pixels')" [title]="tr('Taille libre en pixels (Entrée pour appliquer)')" (keydown.enter)="freeSize($event)" (change)="freeSize($event)" />
      <select class="sel" style="flex:1;min-width:0" [attr.aria-label]="tr('Espacement des lettres')" (change)="spacing($event)">
        <option value="">{{ tr('Lettres…') }}</option><option value="normal">{{ tr('Normal') }}</option><option value="0.5px">{{ tr('Léger') }}</option><option value="1px">{{ tr('Large') }}</option><option value="2px">{{ tr('Très large') }}</option>
      </select>
    </div>
    <select class="sel" [attr.aria-label]="tr('Casse du texte')" (change)="casing($event)">
      <option value="">{{ tr('Casse…') }}</option><option value="none">{{ tr('Normale') }}</option><option value="uppercase">{{ tr('MAJUSCULES') }}</option><option value="lowercase">{{ tr('minuscules') }}</option><option value="capitalize">{{ tr('Première Lettre') }}</option>
    </select>

    <div class="fmt-grid" role="group" [attr.aria-label]="tr('Texte')">
      <button class="tb" [attr.aria-label]="tr('Gras')" [title]="tr('Gras')" style="font-weight:700" (mousedown)="$event.preventDefault()" (click)="run('bold')">B</button>
      <button class="tb" [attr.aria-label]="tr('Italique')" [title]="tr('Italique')" style="font-style:italic;font-family:Georgia,serif" (mousedown)="$event.preventDefault()" (click)="run('italic')">I</button>
      <button class="tb" [attr.aria-label]="tr('Souligné')" [title]="tr('Souligné')" style="text-decoration:underline" (mousedown)="$event.preventDefault()" (click)="run('underline')">U</button>
      <button class="tb" [attr.aria-label]="tr('Barré')" [title]="tr('Barré')" style="text-decoration:line-through" (mousedown)="$event.preventDefault()" (click)="run('strikeThrough')">S</button>
    </div>

    <span class="sub-cap">{{ tr('Couleur du texte') }}</span>
    <div class="fmt-colors" role="group" [attr.aria-label]="tr('Couleur du texte')">
      <label class="swatch" [title]="tr('Choisir une couleur')" [style.background]="textColor()"><span class="swatch-a" [style.color]="contrast(textColor())">A</span>
        <input type="color" [attr.aria-label]="tr('Couleur du texte')" [value]="textColor()" (input)="applyColor('foreColor', $any($event.target).value)" /></label>
      @for (c of textPalette; track c) {
        <button class="sw" [style.background]="c" [attr.aria-label]="tr('Texte {0}', c)" [title]="c" (mousedown)="$event.preventDefault()" (click)="applyColor('foreColor', c)"></button>
      }
    </div>
    <div class="fmt-colors" role="group" [attr.aria-label]="tr('Couleurs du modèle')">
      <span class="hint" [title]="tr('Couleurs de la marque, enregistrées dans le modèle. Maj+clic sur une pastille pour la retirer.')">{{ tr('Modèle') }}</span>
      @for (c of palette(); track c) {
        <button class="sw" [style.background]="c" [attr.aria-label]="tr('Couleur du modèle {0}', c)" [title]="tr('{0} (Maj+clic : retirer)', c)" (mousedown)="$event.preventDefault()" (click)="paletteClick(c, $event)"></button>
      }
      <button class="btn xs" [title]="tr('Ajouter la couleur du texte courante aux couleurs du modèle')" (mousedown)="$event.preventDefault()" (click)="block2('palette-add', textColor())">+</button>
    </div>
    <span class="sub-cap">{{ tr('Fond du texte') }}</span>
    <div class="fmt-colors" role="group" [attr.aria-label]="tr('Fond du texte')">
      <label class="swatch" [title]="tr('Choisir une couleur de fond')" [style.background]="bgColor()"><span class="swatch-a" [style.color]="contrast(bgColor())">A</span>
        <input type="color" [attr.aria-label]="tr('Fond du texte')" [value]="bgColor()" (input)="applyColor('hiliteColor', $any($event.target).value)" /></label>
      @for (c of bgPalette; track c) {
        <button class="sw" [style.background]="c" [attr.aria-label]="tr('Fond {0}', c)" [title]="c" (mousedown)="$event.preventDefault()" (click)="applyColor('hiliteColor', c)"></button>
      }
      <button class="btn xs" [title]="tr('Retirer la couleur de fond')" (mousedown)="$event.preventDefault()" (click)="run('hiliteColor', 'transparent')">{{ tr('Aucun') }}</button>
    </div>
    <span class="sub-cap">{{ tr('Alignement du paragraphe') }}</span>
    <div class="fmt-grid" role="group" [attr.aria-label]="tr('Alignement du paragraphe')">
      <button class="tb" [attr.aria-label]="tr('Citation')" [title]="tr('Citation')" style="font-weight:700;font-size:16px" (mousedown)="$event.preventDefault()" (click)="run('formatBlock', '<blockquote>')">66</button>
      <button class="tb" [attr.aria-label]="tr('Aligner le paragraphe à gauche')" [title]="tr('Aligner le paragraphe à gauche')" (mousedown)="$event.preventDefault()" (click)="run('justifyLeft')"><ks-i name="left" /></button>
      <button class="tb" [attr.aria-label]="tr('Centrer le paragraphe')" [title]="tr('Centrer le paragraphe')" (mousedown)="$event.preventDefault()" (click)="run('justifyCenter')"><ks-i name="center" /></button>
      <button class="tb" [attr.aria-label]="tr('Aligner le paragraphe à droite')" [title]="tr('Aligner le paragraphe à droite')" (mousedown)="$event.preventDefault()" (click)="run('justifyRight')"><ks-i name="right" /></button>
    </div>

    <span class="sub-cap">{{ tr('Listes') }}</span>
    <div class="fmt-grid" role="group" [attr.aria-label]="tr('Listes')">
      <button class="tb" [attr.aria-label]="tr('Liste à puces')" [title]="tr('Liste à puces')" (mousedown)="$event.preventDefault()" (click)="block2('list-type', { kind: 'ul' })"><ks-i name="ul" /></button>
      <button class="tb" [attr.aria-label]="tr('Liste numérotée')" [title]="tr('Liste numérotée')" (mousedown)="$event.preventDefault()" (click)="block2('list-type', { kind: 'ol' })"><ks-i name="ol" /></button>
      <button class="tb" [attr.aria-label]="tr('Retrait vers la gauche')" [title]="tr('Remonter d’un niveau (Maj+Tab)')" (mousedown)="$event.preventDefault()" (click)="block2('indent-less')"><ks-i name="outdent" /></button>
      <button class="tb" [attr.aria-label]="tr('Retrait vers la droite')" [title]="tr('Descendre d’un niveau : imbriquer une liste (Tab)')" (mousedown)="$event.preventDefault()" (click)="block2('indent-more')"><ks-i name="indent" /></button>
    </div>
    <select class="sel" [attr.aria-label]="tr('Style des puces')" [title]="tr('Style des puces de la liste courante')" (change)="listStyle('ul', $event)">
      <option value="">{{ tr('Puces…') }}</option>
      <option value="disc">{{ tr('● Disque') }}</option><option value="circle">{{ tr('○ Cercle') }}</option><option value="square">{{ tr('■ Carré') }}</option><option value="none">{{ tr('Aucune') }}</option>
    </select>
    <select class="sel" [attr.aria-label]="tr('Style de numérotation')" [title]="tr('Style de numérotation de la liste courante')" (change)="listStyle('ol', $event)">
      <option value="">{{ tr('Numérotation…') }}</option>
      <option value="decimal">1. 2. 3.</option><option value="decimal-leading-zero">01. 02. 03.</option>
      <option value="lower-alpha">a. b. c.</option><option value="upper-alpha">A. B. C.</option>
      <option value="lower-roman">{{ tr('i. ii. iii.') }}</option><option value="upper-roman">{{ tr('I. II. III.') }}</option>
    </select>
    <div class="fmt-row">
      <span class="hint">{{ tr('Commencer à') }}</span>
      <input class="inp" type="number" min="1" max="999" value="1" [attr.aria-label]="tr('Numéro de départ de la liste')" (change)="block2('list-start', +$any($event.target).value || 1)" />
    </div>

    <span class="sub-cap">{{ tr('Paragraphe') }}</span>
    <select class="sel" [attr.aria-label]="tr('Interligne')" (change)="applyBlock('line-height', $event)">
      <option value="">{{ tr('Interligne…') }}</option><option value="1">1</option><option value="1.15">1,15</option><option value="1.5">1,5</option><option value="2">2</option>
    </select>
    <div class="fmt-row">
      <select class="sel" style="flex:1;min-width:0" [attr.aria-label]="tr('Espace avant le paragraphe')" (change)="applyBlock('space-before', $event)">
        <option value="">{{ tr('Avant…') }}</option><option value="0">0</option><option value="6">{{ tr('6 px') }}</option><option value="12">{{ tr('12 px') }}</option><option value="24">{{ tr('24 px') }}</option>
      </select>
      <select class="sel" style="flex:1;min-width:0" [attr.aria-label]="tr('Espace après le paragraphe')" (change)="applyBlock('space-after', $event)">
        <option value="">{{ tr('Après…') }}</option><option value="0">0</option><option value="6">{{ tr('6 px') }}</option><option value="12">{{ tr('12 px') }}</option><option value="24">{{ tr('24 px') }}</option>
      </select>
    </div>
    <div class="fmt-btns" role="group" [attr.aria-label]="tr('Retrait du paragraphe')">
      <button class="btn xs" [title]="tr('Diminuer le retrait')" (mousedown)="$event.preventDefault()" (click)="block2('indent-less')">{{ tr('← Retrait') }}</button>
      <button class="btn xs" [title]="tr('Augmenter le retrait')" (mousedown)="$event.preventDefault()" (click)="block2('indent-more')">{{ tr('Retrait →') }}</button>
      <button class="btn xs" style="grid-column:1 / -1" [title]="tr('Retrait de la première ligne')" (mousedown)="$event.preventDefault()" (click)="block2('first-indent')">{{ tr('Retrait 1re ligne') }}</button>
    </div>
    <select class="sel" [attr.aria-label]="tr('Motif du paragraphe')" [title]="tr('Encadré : barre, fond coloré…')" (change)="applyBlock('pattern', $event)">
      <option value="">{{ tr('Motif…') }}</option>
      <option value="none">{{ tr('Aucun motif') }}</option><option value="bar">{{ tr('Barre à gauche') }}</option><option value="info">{{ tr('Info (bleu)') }}</option>
      <option value="success">{{ tr('Succès (vert)') }}</option><option value="warning">{{ tr('Attention (orange)') }}</option><option value="danger">{{ tr('Erreur (rouge)') }}</option><option value="quote">{{ tr('Citation') }}</option>
      <option value="info+i">{{ tr('ℹ️ Info avec icône') }}</option><option value="success+i">{{ tr('✅ Succès avec icône') }}</option><option value="warning+i">{{ tr('⚠️ Attention avec icône') }}</option><option value="danger+i">{{ tr('⛔ Erreur avec icône') }}</option>
    </select>
    <select class="sel" [attr.aria-label]="tr('Séparateur')" [title]="tr('Insérer une ligne de séparation')" (change)="applyBlock('hr', $event)">
      <option value="">{{ tr('Séparateur…') }}</option>
      <option value="thin">{{ tr('Ligne fine') }}</option><option value="thick">{{ tr('Ligne épaisse') }}</option><option value="dotted">{{ tr('Pointillée') }}</option><option value="dashed">{{ tr('Tirets') }}</option><option value="double">{{ tr('Double') }}</option>
      <option value="space-12">{{ tr('Espace de 12 px') }}</option><option value="space-24">{{ tr('Espace de 24 px') }}</option><option value="space-48">{{ tr('Espace de 48 px') }}</option>
    </select>
    <div class="fmt-row">
      <input class="inp" style="flex:1;min-width:0" [attr.aria-label]="tr('Nom du nouveau style')" [placeholder]="tr('Nom du style')" [value]="styleName()" (input)="styleName.set($any($event.target).value)" />
      @if (customStyles().includes(styleName().trim())) {
        <button class="btn xs" [title]="tr('Supprimer ce style')" (mousedown)="$event.preventDefault()" (click)="block2('delete-style', styleName().trim()); styleName.set('')">✕</button>
      }
      <button class="btn xs soft" [title]="tr('Enregistre la mise en forme du paragraphe courant (taille, couleur, interligne…) comme style réutilisable')" [disabled]="!styleName().trim()" (mousedown)="$event.preventDefault()" (click)="block2('save-style', styleName().trim())">{{ tr('Créer') }}</button>
    </div>

    <div class="fmt-grid" role="group" [attr.aria-label]="tr('Autres')">
      <button class="tb" [attr.aria-label]="tr('Exposant')" [title]="tr('Exposant')" style="font-size:13px" (mousedown)="$event.preventDefault()" (click)="run('superscript')">x<sup>2</sup></button>
      <button class="tb" [attr.aria-label]="tr('Indice')" [title]="tr('Indice')" style="font-size:13px" (mousedown)="$event.preventDefault()" (click)="run('subscript')">x<sub>2</sub></button>
      <button class="tb" [attr.aria-label]="tr('Effacer la mise en forme')" [title]="tr('Effacer la mise en forme')" (mousedown)="$event.preventDefault()" (click)="run('removeFormat')"><ks-i name="clear" /></button>
      <button class="tb" [attr.aria-label]="tr('Annuler')" [title]="tr('Annuler')" (mousedown)="$event.preventDefault()" (click)="run('undo')"><ks-i name="undo" /></button>
      <button class="tb" [attr.aria-label]="tr('Rétablir')" [title]="tr('Rétablir')" (mousedown)="$event.preventDefault()" (click)="run('redo')"><ks-i name="redo" /></button>
    </div>

    
    <div class="fmt-sep"></div>
    <span class="cap">{{ tr('Tableau') }}</span>
    <div class="fmt-row">
      <input class="inp" type="number" min="1" max="20" [attr.aria-label]="tr('Nombre de lignes')" [value]="tRows()" (input)="tRows.set(+$any($event.target).value || 1)" />
      <span class="hint">{{ tr('lignes ×') }}</span>
      <input class="inp" type="number" min="1" max="10" [attr.aria-label]="tr('Nombre de colonnes')" [value]="tCols()" (input)="tCols.set(+$any($event.target).value || 1)" />
    </div>
    @if (!tableCtx().inTable) {
      <button class="btn xs soft" [title]="tr('Insérer un tableau à la position du curseur')" (mousedown)="$event.preventDefault()" (click)="insertTable('caret')">{{ tr('Insérer un tableau') }}</button>
    } @else {
      <div class="fmt-btns" role="group" [attr.aria-label]="tr('Nouveau tableau')">
        <button class="btn xs soft" [title]="tr('Insérer un tableau dans la cellule courante')" (mousedown)="$event.preventDefault()" (click)="insertTable('cell')">{{ tr('Dans la cellule') }}</button>
        <button class="btn xs soft" [title]="tr('Insérer un nouveau tableau juste après celui-ci')" (mousedown)="$event.preventDefault()" (click)="insertTable('after')">{{ tr('Après') }}</button>
      </div>
      @if (tableCtx().nested) {
        <button class="btn xs" [title]="tr('Revenir au tableau qui contient celui-ci')" (mousedown)="$event.preventDefault()" (click)="table('parent')">{{ tr('↖ Tableau parent') }}</button>
      }
    }

    <span class="sub-cap">{{ tableCtx().inTable ? tr('Bordures de ce tableau') : tr('Bordures du nouveau tableau') }}</span>
    <select class="sel" [attr.aria-label]="tr('Type de bordures')" (change)="setBorder({ mode: $any($event.target).value })">
      @for (m of borderModes; track m.v) { <option [value]="m.v" [selected]="borders().mode === m.v">{{ tr(m.l) }}</option> }
    </select>
    @if (borders().mode !== 'none') {
      <select class="sel" [attr.aria-label]="tr('Style de trait')" (change)="setBorder({ style: $any($event.target).value })">
        @for (s of borderStyles; track s.v) { <option [value]="s.v" [selected]="borders().style === s.v">{{ tr(s.l) }}</option> }
      </select>
      <div class="fmt-row">
        <input type="color" [attr.aria-label]="tr('Couleur des bordures')" [value]="borders().color" (input)="setBorder({ color: $any($event.target).value })" />
        <input class="inp" type="number" min="1" max="6" [attr.aria-label]="tr('Épaisseur des bordures')" [value]="borders().width" (input)="setBorder({ width: +$any($event.target).value || 1 })" />
        <span class="hint">{{ tr('px') }}</span>
      </div>
    }

    <span class="sub-cap">{{ tableCtx().inTable ? tr('Style de ce tableau') : tr('Style du nouveau tableau') }}</span>
    <select class="sel" [attr.aria-label]="tr('Style du tableau')" (change)="setPreset($any($event.target).value)">
      @for (p of lookPresets; track p.v) { <option [value]="p.v" [selected]="preset() === p.v">{{ tr(p.l) }}</option> }
    </select>
    @if (look().header) {
      <div class="fmt-row">
        <span class="hint">{{ tr('En-tête') }}</span>
        <input type="color" [attr.aria-label]="tr('Couleur de la ligne d’en-tête')" [value]="look().accent" (input)="setLook({ accent: $any($event.target).value })" />
      </div>
    }
    <div class="fmt-row">
      <select class="sel" style="flex:1;min-width:0" [attr.aria-label]="tr('Espacement des cellules')" (change)="setLook({ pad: +$any($event.target).value })">
        <option value="2" [selected]="look().pad === 2">{{ tr('Serré') }}</option><option value="6" [selected]="look().pad === 6">{{ tr('Normal') }}</option><option value="12" [selected]="look().pad === 12">{{ tr('Aéré') }}</option>
      </select>
      <select class="sel" style="flex:1;min-width:0" [attr.aria-label]="tr('Largeur du tableau')" (change)="setLook({ full: $any($event.target).value === '1' })">
        <option value="1" [selected]="look().full">100 %</option><option value="0" [selected]="!look().full">{{ tr('Auto') }}</option>
      </select>
    </div>

    @if (tableCtx().inTable) {
      <span class="sub-cap">{{ tr('Lignes et colonnes') }}</span>
      <div class="fmt-btns" role="group" [attr.aria-label]="tr('Lignes et colonnes')">
        <button class="btn xs" [title]="tr('Insérer une ligne au-dessus')" (mousedown)="$event.preventDefault()" (click)="table('row-above')">{{ tr('↑ Ligne') }}</button>
        <button class="btn xs" [title]="tr('Insérer une ligne en dessous')" (mousedown)="$event.preventDefault()" (click)="table('row-below')">{{ tr('↓ Ligne') }}</button>
        <button class="btn xs" [title]="tr('Insérer une colonne à gauche')" (mousedown)="$event.preventDefault()" (click)="table('col-left')">{{ tr('← Colonne') }}</button>
        <button class="btn xs" [title]="tr('Insérer une colonne à droite')" (mousedown)="$event.preventDefault()" (click)="table('col-right')">{{ tr('→ Colonne') }}</button>
        <button class="btn xs" [title]="tr('Supprimer la ligne')" (mousedown)="$event.preventDefault()" (click)="table('row-del')">{{ tr('✕ Ligne') }}</button>
        <button class="btn xs" [title]="tr('Supprimer la colonne')" (mousedown)="$event.preventDefault()" (click)="table('col-del')">{{ tr('✕ Colonne') }}</button>
      </div>

      <span class="sub-cap">{{ tr('Fusion') }}</span>
      <div class="fmt-btns" role="group" [attr.aria-label]="tr('Fusion des cellules')">
        <button class="btn xs" [title]="tableCtx().multi ? tr('Fusionner les cellules sélectionnées') : tr('Fusionner avec la cellule de droite')" (mousedown)="$event.preventDefault()" (click)="table('merge')">{{ tableCtx().multi ? tr('Fusionner') : tr('Fusion →') }}</button>
        <button class="btn xs" [title]="tr('Fusionner avec la cellule du dessous')" (mousedown)="$event.preventDefault()" (click)="table('merge-down')">{{ tr('Fusion ↓') }}</button>
        <button class="btn xs" style="grid-column:1 / -1" [title]="tr('Scinder la cellule fusionnée')" [disabled]="!tableCtx().merged" (mousedown)="$event.preventDefault()" (click)="table('split')">{{ tr('Scinder') }}</button>
      </div>

      <span class="sub-cap">{{ tr('Cellule sélectionnée') }}</span>
      <div class="fmt-grid" role="group" [attr.aria-label]="tr('Alignement horizontal de la cellule')">
        <button class="tb" [attr.aria-label]="tr('Cellule : texte à gauche')" [title]="tr('Texte à gauche (cellule seulement)')" (mousedown)="$event.preventDefault()" (click)="table('align-cell', 'left')"><ks-i name="left" /></button>
        <button class="tb" [attr.aria-label]="tr('Cellule : texte centré')" [title]="tr('Texte centré (cellule seulement)')" (mousedown)="$event.preventDefault()" (click)="table('align-cell', 'center')"><ks-i name="center" /></button>
        <button class="tb" [attr.aria-label]="tr('Cellule : texte à droite')" [title]="tr('Texte à droite (cellule seulement)')" (mousedown)="$event.preventDefault()" (click)="table('align-cell', 'right')"><ks-i name="right" /></button>
      </div>
      <div class="fmt-btns" role="group" [attr.aria-label]="tr('Alignement vertical de la cellule')">
        <button class="btn xs" [title]="tr('Aligner en haut')" (mousedown)="$event.preventDefault()" (click)="table('valign', 'top')">{{ tr('Haut') }}</button>
        <button class="btn xs" [title]="tr('Centrer verticalement')" (mousedown)="$event.preventDefault()" (click)="table('valign', 'middle')">{{ tr('Milieu') }}</button>
        <button class="btn xs" style="grid-column:1 / -1" [title]="tr('Aligner en bas')" (mousedown)="$event.preventDefault()" (click)="table('valign', 'bottom')">{{ tr('Bas') }}</button>
      </div>
      <div class="fmt-row">
        <span class="hint">{{ tr('Fond') }}</span>
        <input type="color" [attr.aria-label]="tr('Couleur de fond de la cellule')" value="#eef3ff" (input)="table('bg', $any($event.target).value)" />
        <button class="btn xs" [title]="tr('Retirer le fond')" (mousedown)="$event.preventDefault()" (click)="table('bg', null)">{{ tr('Aucun') }}</button>
      </div>
      <button class="btn xs" [title]="tr('Supprimer le tableau')" (mousedown)="$event.preventDefault()" (click)="table('table-del')">{{ tr('Supprimer le tableau') }}</button>
    }
    <label class="radio" style="margin:0;font-size:12px" [title]="tr('Repères en pointillés autour des cellules : visibles seulement dans l’éditeur')"><input type="checkbox" [checked]="store.tableGuides()" (change)="store.tableGuides.set($any($event.target).checked)" /> {{ tr('Repères des cellules') }}</label>
  `,
})
export class FormatPanel {
  protected readonly tr = tr;
  readonly store = inject(Store);
  readonly fonts = ['Segoe UI', 'Arial', 'Calibri', 'Georgia', 'Times New Roman', 'Verdana', 'Tahoma', 'Courier New'];
  readonly sizes = [{ v: '1', l: '10 px' }, { v: '2', l: '13 px' }, { v: '3', l: '16 px' }, { v: '4', l: '18 px' }, { v: '5', l: '24 px' }, { v: '6', l: '32 px' }];
  readonly borderModes = [
    { v: 'all', l: 'Toutes les bordures' },
    { v: 'none', l: 'Aucune bordure' },
    { v: 'outer', l: 'Contour seulement' },
    { v: 'inner', l: 'Entre les cellules' },
    { v: 'horizontal', l: 'Lignes horizontales' },
    { v: 'vertical', l: 'Lignes verticales' },
  ];
  readonly borderStyles = [
    { v: 'solid', l: 'Trait continu' },
    { v: 'dashed', l: 'Tirets' },
    { v: 'dotted', l: 'Pointillés' },
    { v: 'double', l: 'Double trait' },
  ];

  readonly tableCtx = this.store.tableCtx;
  readonly borders = this.store.tableBorders;
  readonly look = this.store.tableLook;
  readonly lookPresets = [
    { v: 'plain', l: 'Simple' },
    { v: 'header', l: 'En-tête coloré' },
    { v: 'zebra', l: 'Lignes alternées' },
    { v: 'both', l: 'En-tête + alternées' },
  ];
  preset(): string {
    const l = this.look();
    return l.header && l.zebra ? 'both' : l.header ? 'header' : l.zebra ? 'zebra' : 'plain';
  }

  setPreset(v: string): void {
    this.setLook({ header: v === 'header' || v === 'both', zebra: v === 'zebra' || v === 'both' });
  }

  setLook(p: Partial<TableLook>): void {
    const next = { ...this.look(), ...p } as TableLook;
    this.store.tableLook.set(next);
    if (this.tableCtx().inTable) this.table('look', next);
  }

  readonly tRows = signal(3);
  readonly tCols = signal(3);

  run(cmd: string, value?: string): void {
    this.store.formatter?.(cmd, value);
  }

  table(cmd: string, arg?: unknown): void {
    this.store.tableCmd?.(cmd, arg);
  }

  insertTable(where: 'caret' | 'cell' | 'after'): void {
    this.table('insert', { rows: this.tRows(), cols: this.tCols(), borders: this.borders(), look: this.look(), where });
  }

  setBorder(p: Partial<BorderCfg>): void {
    const next = { ...this.borders(), ...p } as BorderCfg;
    this.store.tableBorders.set(next);
    if (this.tableCtx().inTable) this.table('borders', next);
  }

  block2(cmd: string, arg?: unknown): void {
    this.store.blockCmd?.(cmd, arg);
  }

  applyBlock(cmd: string, e: Event): void {
    const sel = e.target as HTMLSelectElement;
    const v = sel.value;
    if (v === '') return;
    this.block2(cmd, cmd === 'pattern' && v === 'none' ? 'none' : v);
    sel.value = '';
  }

  readonly namedBuiltin = Object.keys(NAMED_STYLES);
  readonly styleName = signal('');
  readonly customStyles = computed<string[]>(() => Object.keys(this.store.def()?.paragraphStyles ?? {}));
  readonly palette = computed<string[]>(() => this.store.def()?.palette ?? []);

  applyNamed(e: Event): void {
    const sel = e.target as HTMLSelectElement;
    const v = sel.value;
    sel.value = '';
    if (!v) return;
    const name = v.slice(2);
    const css = v.startsWith('b:') ? NAMED_STYLES[name] : this.store.def()?.paragraphStyles?.[name];
    if (css) this.block2('named', css);
  }

  freeSize(e: Event): void {
    const input = e.target as HTMLInputElement;
    const n = Math.round(Number(input.value));
    if (n >= 8 && n <= 96) this.run('spanStyle', JSON.stringify({ 'font-size': `${n}px` }));
  }

  spacing(e: Event): void {
    const sel = e.target as HTMLSelectElement;
    if (sel.value) this.run('spanStyle', JSON.stringify({ 'letter-spacing': sel.value }));
    sel.value = '';
  }

  casing(e: Event): void {
    const sel = e.target as HTMLSelectElement;
    if (sel.value) this.run('spanStyle', JSON.stringify({ 'text-transform': sel.value }));
    sel.value = '';
  }

  paletteClick(color: string, e: MouseEvent): void {
    if (e.shiftKey) this.block2('palette-remove', color);
    else this.applyColor('foreColor', color);
  }

  listStyle(kind: 'ul' | 'ol', e: Event): void {
    const sel = e.target as HTMLSelectElement;
    if (!sel.value) return;
    this.block2('list-style', { kind, style: sel.value });
    sel.value = '';
  }

  block(e: Event): void { this.run('formatBlock', `<${(e.target as HTMLSelectElement).value}>`); }

  font(e: Event): void {
    const sel = e.target as HTMLSelectElement;
    if (sel.value) this.run('fontName', sel.value);
    sel.value = '';
  }

  size(e: Event): void {
    const sel = e.target as HTMLSelectElement;
    if (sel.value) this.run('fontSize', sel.value);
    sel.value = '';
  }

  readonly textPalette = ['#000000', '#c0392b', '#e67e22', '#d4a017', '#1e8449', '#2748c9', '#8e44ad', '#7f8c8d'];
  readonly bgPalette = ['#fff2a8', '#ffd6d6', '#ffe0b8', '#d7f5dc', '#d6e4ff', '#e6dcff', '#eeeeee'];
  readonly textColor = signal('#c0392b');
  readonly bgColor = signal('#fff2a8');

  applyColor(cmd: 'foreColor' | 'hiliteColor', value: string): void {
    (cmd === 'foreColor' ? this.textColor : this.bgColor).set(value);
    this.run(cmd, value);
  }

  contrast(hex: string): string {
    const n = parseInt(hex.replace('#', ''), 16) || 0;
    const lum = 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
    return lum > 150 ? '#1b2030' : '#ffffff';
  }
}
