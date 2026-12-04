import {Component, Input, ChangeDetectionStrategy} from '@angular/core';

@Component({
  selector: 'app-skill-change-indicator',
  template: `<span [class.decrease]="change < 0">{{ change > 0 ? '▲' : '▼' }}</span>`,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: `
    :host {
      font-size: 1rem;
      color: green;
      text-shadow: 1px 1px 1px black;
    }

    .decrease {
      color: red;
    }
  `
})
export class SkillChangeIndicatorComponent {
  @Input({required: true}) change!: number;
}
