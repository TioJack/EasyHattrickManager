import {SubskillEditService} from '../services/subskill-edit.service';
import {TestBed} from '@angular/core/testing';
import {provideRouter} from '@angular/router';
import {provideTranslateService} from '@ngx-translate/core';
import {BehaviorSubject} from 'rxjs';
import {PlayerTableComponent} from './player-table.component';
import {UserConfigService} from '../services/user-config.service';

describe('Player table with zero skills', () => {
  const zeroPlayer = {
    id: 123, firstName: 'Coach', lastName: 'Zero', countryId: 1,
    age: 40, ageDays: 0, tsi: 0, salary: 0, specialty: 0,
    injuryLevel: -1, cards: 0, playerCategoryId: 0,
    leadership: 0, experience: 0, playerForm: 0, loyalty: 0,
    staminaSkill: 0, keeperSkill: 0, defenderSkill: 0, playmakerSkill: 0,
    wingerSkill: 0, passingSkill: 0, scorerSkill: 0, setPiecesSkill: 0,
    htms: 0, htms28: 0, playerSubSkill: null, playerFormInfo: null, changes: {}
  };
  const config = new BehaviorSubject({
    showSubSkills: false, showTrainingInfo: true,
    currency: {currencyRate: 1, currencyCode: 'EUR'}
  });

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [PlayerTableComponent],
      providers: [{provide: SubskillEditService, useValue: {editing: false, getHtms: (player: any) => player.playerSubSkill}}, provideRouter([]), provideTranslateService(),
        {provide: UserConfigService, useValue: {userConfig$: config}}]
    });
  });

  for (const playerTraining of [null, undefined]) {
    for (const showSubSkills of [false, true]) {
      it(`renders zero skills and subsequent rows with training=${playerTraining} and subskills=${showSubSkills}`, () => {
        config.next({...config.value, showTrainingInfo: true, showSubSkills});
        const fixture = TestBed.createComponent(PlayerTableComponent);
        fixture.componentRef.setInput('players', [
          {...zeroPlayer, playerTraining},
          {...zeroPlayer, id: 456, firstName: 'Next', keeperSkill: 7, playerTraining: {keeper: 75.5}}
        ]);

        expect(() => fixture.detectChanges()).not.toThrow();
        const root: HTMLElement = fixture.nativeElement;
        const rows = root.querySelectorAll('tbody tr');
        expect(rows.length).toBe(2);
        const skills = rows[0].querySelectorAll<HTMLElement>('.skill-cell');
        expect(skills.length).toBe(12);
        skills.forEach((cell, index) => {
          const hasSublevel = showSubSkills && index !== 0 && index !== 4;
          expect(cell.textContent?.trim()).toBe(hasSublevel ? '0.00' : '0');
          expect(cell.title).not.toContain('%');
        });
        const nextKeeper = rows[1].querySelectorAll<HTMLElement>('.skill-cell')[5];
        expect(nextKeeper.textContent?.trim()).toBe(showSubSkills ? '7.00' : '7');
        expect(nextKeeper.title).toContain('75.50%');
        expect(nextKeeper.style.backgroundColor).not.toBe('');

        config.next({...config.value, showTrainingInfo: false});
        fixture.detectChanges();
        expect(nextKeeper.title).not.toContain('%');
        expect(nextKeeper.style.backgroundColor).toBe('');
      });
    }
  }

  it('shows the calculated experience sublevel and falls back to the known integer when it is hidden', () => {
    config.next({...config.value, showSubSkills: true});
    const fixture = TestBed.createComponent(PlayerTableComponent);
    fixture.componentRef.setInput('players', [{...zeroPlayer, experience: 6, playerExpInfo: {exp: 6.0385}}]);
    fixture.detectChanges();
    const experience: HTMLElement = fixture.nativeElement.querySelectorAll('.skill-cell')[1];
    expect(experience.textContent?.trim()).toBe('6.03');
    config.next({...config.value, showSubSkills: false});
    fixture.detectChanges();
    expect(experience.textContent?.trim()).toBe('6');
  });

  it('shows weekly changes before the values without moving them or widening cells', () => {
    config.next({...config.value, showSubSkills: true, showTrainingInfo: true});
    const fixture = TestBed.createComponent(PlayerTableComponent);
    const player = {...zeroPlayer, leadership: 4, keeperSkill: 7, salary: 24000, playerTraining: {keeper: 75.5}};
    fixture.componentRef.setInput('players', [player]);
    fixture.detectChanges();

    const root: HTMLElement = fixture.nativeElement;
    root.style.width = '480px';
    const skills = root.querySelectorAll<HTMLElement>('.skill-cell');
    const salary = root.querySelector<HTMLElement>('.salary-cell')!;
    const keeper = skills[5];
    const changedCells = [skills[0], keeper, salary];
    const valuePositions = () => changedCells.map(cell => cell.querySelector('.weekly-value')!.getBoundingClientRect().left);
    const cellWidths = changedCells.map(cell => cell.offsetWidth);
    const numberPositions = valuePositions();
    expect(root.querySelectorAll('.weekly-change').length).toBe(0);

    fixture.componentRef.setInput('players', [{...player, changes: {leadership: 1, keeperSkill: -1, salary: 1200, loyalty: 0}}]);
    fixture.detectChanges();

    expect(root.querySelectorAll('.weekly-change').length).toBe(3);
    expect(skills[0].querySelector('.weekly-change')?.textContent).toBe('▲');
    expect(keeper.querySelector('.weekly-change')?.textContent).toBe('▼');
    for (const cell of changedCells) {
      const marker = cell.querySelector('.weekly-change')!.getBoundingClientRect();
      const value = cell.querySelector('.weekly-value')!.getBoundingClientRect();
      expect(marker.left).toBeGreaterThanOrEqual(cell.getBoundingClientRect().left);
      expect(marker.right).toBeLessThan(value.left);
      expect(marker.top + marker.height / 2).toBeCloseTo(value.top + value.height / 2, 0);
    }
    expect(keeper.title).toContain('75.50%');
    expect(keeper.style.backgroundColor).not.toBe('');
    expect(getComputedStyle(salary.querySelector('.weekly-change span')!).color).toBe('rgb(0, 128, 0)');
    expect(changedCells.map(cell => cell.offsetWidth)).toEqual(cellWidths);
    expect(valuePositions()).toEqual(numberPositions);
  });

  it('truncates experience to two decimal places without displaying an unobserved level-up', () => {
    config.next({...config.value, showSubSkills: true});
    const fixture = TestBed.createComponent(PlayerTableComponent);
    fixture.componentRef.setInput('players', [
      {...zeroPlayer, playerExpInfo: {exp: 0.35 / 100}},
      {...zeroPlayer, id: 456, experience: 6, playerExpInfo: {exp: 6.999999999999999}}
    ]);
    fixture.detectChanges();
    const rows = fixture.nativeElement.querySelectorAll('tbody tr');
    expect(rows[0].querySelectorAll('.skill-cell')[1].textContent.trim()).toBe('0.00');
    expect(rows[1].querySelectorAll('.skill-cell')[1].textContent.trim()).toBe('6.99');
  });

  it('tints changed attributes and salary and keeps the training background on skills', () => {
    config.next({...config.value, showTrainingInfo: true});
    const fixture = TestBed.createComponent(PlayerTableComponent);
    const player = {...zeroPlayer, playerTraining: {keeper: 75.5}};
    fixture.componentRef.setInput('players', [player]);
    fixture.detectChanges();

    const root: HTMLElement = fixture.nativeElement;
    const cells = [...root.querySelectorAll('.skill-cell, .salary-cell')];
    const backgrounds = () => cells.map(cell => getComputedStyle(cell).backgroundColor);
    const originalBackgrounds = backgrounds();

    fixture.componentRef.setInput('players', [{...player, changes: {
      leadership: 1, experience: -1, playerForm: 1, staminaSkill: -1, loyalty: 1, keeperSkill: -1, salary: -1200
    }}]);
    fixture.detectChanges();

    const changedBackgrounds = backgrounds();
    expect(root.querySelectorAll('.weekly-increase').length).toBe(3);
    expect(root.querySelectorAll('.weekly-decrease').length).toBe(3);
    expect(cells[5].matches('.weekly-increase, .weekly-decrease')).toBeFalse();
    expect(changedBackgrounds.slice(5, -1)).toEqual(originalBackgrounds.slice(5, -1));
    expect(changedBackgrounds[0]).not.toBe(originalBackgrounds[0]);
    expect(changedBackgrounds[1]).not.toBe(changedBackgrounds[0]);
    expect(changedBackgrounds.at(-1)).toBe(changedBackgrounds[1]);
    expect(getComputedStyle(cells.at(-1)!.querySelector('.weekly-change span')!).color).toBe('rgb(255, 0, 0)');

    fixture.componentRef.setInput('players', [{...player, changes: {leadership: 0, salary: 0}}]);
    fixture.detectChanges();
    expect(backgrounds()).toEqual(originalBackgrounds);
  });

  it('uses the same change colors in odd and even rows', () => {
    const fixture = TestBed.createComponent(PlayerTableComponent);
    const player = {...zeroPlayer, changes: {leadership: 1, salary: -1200}};
    fixture.componentRef.setInput('players', [player, {...player, id: 456}]);
    fixture.detectChanges();

    const root: HTMLElement = fixture.nativeElement;
    const backgrounds = (selector: string) =>
      Array.from(root.querySelectorAll(selector), cell => getComputedStyle(cell).backgroundColor);
    const [oddIncrease, evenIncrease] = backgrounds('.weekly-increase');
    const [oddDecrease, evenDecrease] = backgrounds('.weekly-decrease');
    const [oddUnchanged, evenUnchanged] = backgrounds('tbody td.skill-cell:nth-of-type(7)');

    expect(oddIncrease).toBe(evenIncrease);
    expect(oddDecrease).toBe(evenDecrease);
    expect(oddIncrease).not.toBe(oddDecrease);
    expect(oddUnchanged).not.toBe(evenUnchanged);
  });
});
