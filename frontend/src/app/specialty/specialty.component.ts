import {Component, Input, ChangeDetectionStrategy} from '@angular/core';

import {TranslatePipe} from '@ngx-translate/core';

@Component({
  selector: 'app-specialty',
  standalone: true,
  imports: [TranslatePipe],
  templateUrl: './specialty.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ['./specialty.component.scss']
})
export class SpecialtyComponent {
  @Input() specialty?: number;

}
