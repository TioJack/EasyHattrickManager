import {Component, ChangeDetectionStrategy} from '@angular/core';
import {TranslatePipe} from '@ngx-translate/core';

@Component({
  selector: 'app-manual',
  imports: [TranslatePipe],
  templateUrl: './manual.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ['./manual.component.scss']
})
export class ManualComponent {}
