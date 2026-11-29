import {TestBed} from '@angular/core/testing';
import {provideTranslateService} from '@ngx-translate/core';
import {DataService} from '../services/data.service';
import {PlayerInfo, TeamExtendedInfo, WeeklyInfo} from '../services/model/data-response';
import {PlayService} from '../services/play.service';
import {PlayerFilterComponent} from './player-filter.component';

describe('Player filtering', () => {
  it('dims players absent from the selected week independently of the saved filter', () => {
    TestBed.configureTestingModule({
      imports: [PlayerFilterComponent],
      providers: [provideTranslateService(), {provide: DataService, useValue: {}}]
    });
    const play = TestBed.inject(PlayService);
    const first = {id: 1, firstName: 'First'} as PlayerInfo;
    const second = {id: 2, firstName: 'Second'} as PlayerInfo;
    const weeklyData = [
      {season: 90, week: 1, players: [first]} as WeeklyInfo,
      {season: 91, week: 1, players: [second]} as WeeklyInfo
    ];
    play.selectTeam({weeklyData} as TeamExtendedInfo);
    play.selectProject({name: 'Team', teamId: 1, iniSeason: 90, iniWeek: 1,
      filter: {mode: 'inclusive', playerIds: [second.id]}, sort: {mode: 'asc', criteria: 'name'}});

    const fixture = TestBed.createComponent(PlayerFilterComponent);
    fixture.componentRef.setInput('players', [first, second]);
    const root: HTMLElement = fixture.nativeElement;
    const dimmed = (id: number) =>
      getComputedStyle(root.querySelector(`label[for="player-${id}"]`)!).color === 'rgb(134, 142, 150)';

    play.goToSeasonAndWeek(90, 1);
    fixture.detectChanges();
    expect(dimmed(first.id)).toBeFalse();
    expect(dimmed(second.id)).toBeTrue();
    const checkbox = root.querySelector<HTMLInputElement>('#player-2')!;
    expect(checkbox.checked).toBeTrue();
    expect(checkbox.disabled).toBeFalse();

    play.goToSeasonAndWeek(91, 1);
    fixture.detectChanges();
    expect(dimmed(first.id)).toBeTrue();
    expect(dimmed(second.id)).toBeFalse();
  });
});
