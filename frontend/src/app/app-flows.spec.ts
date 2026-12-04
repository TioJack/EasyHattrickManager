import 'bootstrap/dist/js/bootstrap.bundle.min.js';
import {HttpTestingController, provideHttpClientTesting} from '@angular/common/http/testing';
import {TestBed} from '@angular/core/testing';
import {NavigationEnd, NavigationStart, Router} from '@angular/router';
import {RouterTestingHarness} from '@angular/router/testing';
import {provideTranslateService, TranslateService} from '@ngx-translate/core';
import {filter, firstValueFrom} from 'rxjs';
import {appConfig} from './app.config';
import {HomeComponent} from './home/home.component';
import {LoginComponent} from './login/login.component';
import {DataResponse, PlayerInfo, UserConfig, WeeklyInfo} from './services/model/data-response';
import {TeamTrainingRequest, TeamTrainingResponse} from './services/model/team-training';

const player: PlayerInfo = {
  id: 42, firstName: 'Ana', nickName: '', lastName: 'Torres',
  agreeability: 2, aggressiveness: 2, honesty: 2, specialty: 0, countryId: 1,
  age: 20, ageDays: 12, tsi: 2000, arrivalDate: '2026-01-01',
  playerForm: 6, experience: 3, loyalty: 8, motherClubBonus: false,
  leadership: 4, salary: 1200, transferListed: false, cards: 0, injuryLevel: -1,
  staminaSkill: 7, keeperSkill: 1, playmakerSkill: 8, scorerSkill: 5,
  passingSkill: 6, wingerSkill: 4, defenderSkill: 3, setPiecesSkill: 2,
  htms: 300, htms28: 900, playerCategoryId: 0,
  playerTraining: {keeper: 0, defender: 0, playmaker: 100, winger: 0, passing: 0, scorer: 0, setPieces: 0}
};

const week: WeeklyInfo = {
  season: 90, week: 3, date: '2026-11-17',
  training: {trainingType: 5, trainingLevel: 100, staminaTrainingPart: 10},
  staff: {
    trainer: {id: 43, name: 'Coach', type: 0, leadership: 4, skillLevel: 4, status: 0, startDate: '2026-01-01', cost: 0},
    staffMembers: []
  },
  players: [player]
};

function teamData(): DataResponse {
  return {
    version: 'test', user: {id: 1, name: 'Test manager'},
    teams: [{team: {id: 7, name: 'Test team'}, league: {id: 1, name: 'League'}, weeklyData: [structuredClone(week)]}],
    userConfig: {
      languageId: 2, dateFormat: 'yyyy-MM-dd', showTrainingInfo: false, showSubSkills: false,
      currency: {countryId: 1, currencyName: 'Euro', currencyCode: 'EUR', currencyRate: 1},
      projects: [{
        name: 'First team', teamId: 7, iniSeason: 90, iniWeek: 3,
        filter: {mode: 'none', playerIds: []}, sort: {mode: 'asc', criteria: 'name'}
      }]
    }
  };
}

function tokenWithExpiry(secondsFromNow: number): string {
  return `e30.${btoa(JSON.stringify({exp: Math.floor(Date.now() / 1000) + secondsFromNow}))}.test`;
}

describe('Frontend routes and workflows', () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;
  let router: Router;
  let previousToken: string | null;

  beforeEach(async () => {
    previousToken = localStorage.getItem('authToken');
    localStorage.removeItem('authToken');
    TestBed.configureTestingModule({
      providers: [...appConfig.providers, provideTranslateService(), provideHttpClientTesting()]
    });
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('2', {
      ehm: {'training-planner': 'Training planner', 'add-training-stage': 'Add training stage', season: 'season'},
      ht: {'skill-playmaker': 'Playmaking'}
    });
    translate.use('2');
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => {
    if (previousToken === null) {
      localStorage.removeItem('authToken');
    } else {
      localStorage.setItem('authToken', previousToken);
    }
    http.verify();
  });

  function element<T extends HTMLElement>(selector: string): T {
    const match = harness.routeNativeElement?.querySelector<T>(selector);
    if (!match) {
      throw new Error(`Missing element ${selector}`);
    }
    return match;
  }

  function respondWithTeam(data: DataResponse): void {
    const roster = http.expectOne({method: 'GET', url: '/backend/data'});
    expect(roster.request.headers.get('Authorization')).toBe(`Bearer ${localStorage.getItem('authToken')}`);
    roster.flush(data);
    harness.detectChanges();
    http.expectOne({method: 'GET', url: '/backend/data/languages'}).flush([{id: 2, name: 'English'}]);
    http.expectOne({method: 'GET', url: '/backend/data/currencies'}).flush([data.userConfig.currency]);
    harness.detectChanges();
  }

  async function openTeam(): Promise<void> {
    localStorage.setItem('authToken', tokenWithExpiry(3600));
    await harness.navigateByUrl('/home', HomeComponent);
    respondWithTeam(teamData());
  }

  for (const session of ['missing', 'expired'] as const) {
    it(`redirects to login when the session is ${session} without retrying the protected route`, async () => {
      if (session === 'expired') {
        localStorage.setItem('authToken', tokenWithExpiry(-3600));
      }
      const attempts: string[] = [];
      const events = router.events.subscribe(event => {
        if (event instanceof NavigationStart) {
          attempts.push(event.url);
        }
      });
      try {
        await harness.navigateByUrl('/home', LoginComponent);
        await harness.fixture.whenStable();
        expect(router.url).toBe('/login');
        expect(attempts).toEqual(['/home', '/login']);
        http.expectNone('/backend/data');
      } finally {
        events.unsubscribe();
      }
    });
  }

  it('submits the login form and loads the roster with the returned token', async () => {
    await harness.navigateByUrl('/login', LoginComponent);
    await harness.fixture.whenStable();
    for (const [field, value] of [['username', 'demo-manager'], ['password', 'example-password']]) {
      const input = element<HTMLInputElement>(`#${field}`);
      input.value = value;
      input.dispatchEvent(new Event('input', {bubbles: true}));
    }
    harness.detectChanges();
    element<HTMLButtonElement>('button[type="submit"]').click();
    const login = http.expectOne({method: 'POST', url: '/backend/login/authenticate'});
    expect(login.request.body).toEqual({username: 'demo-manager', password: 'example-password'});
    const token = tokenWithExpiry(3600);
    const homeOpened = firstValueFrom(router.events.pipe(filter(event =>
      event instanceof NavigationEnd && event.urlAfterRedirects === '/home'
    )));
    login.flush(token);
    await homeOpened;
    harness.detectChanges();

    expect(localStorage.getItem('authToken')).toBe(token);
    respondWithTeam(teamData());
    expect(router.url).toBe('/home');
    expect(element('app-player-card').textContent).toContain('Ana');
  });

  it('opens the project menu with ArrowDown and restores focus on Escape', async () => {
    await openTeam();
    const trigger = element<HTMLButtonElement>('#teamDropdownMenuButton');
    const item = element<HTMLButtonElement>('[aria-labelledby="teamDropdownMenuButton"] .dropdown-item');
    trigger.focus();
    trigger.dispatchEvent(new KeyboardEvent('keydown', {key: 'ArrowDown', bubbles: true, cancelable: true}));
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement).toBe(item);

    item.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true, cancelable: true}));
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(trigger);
  });

  it('calculates and saves a training stage and restores it when reopening the roster', async () => {
    await openTeam();
    const openPlanner = 'button[title="Training planner"]';
    const savePlan = '.planner-project-actions .btn-success';
    const stages = '.planner-segment--form';
    const projectedPlaymaking = '.planner-result-slot tr:has([title="Playmaking"]) td:last-child';
    element<HTMLButtonElement>(openPlanner).click();
    harness.detectChanges();
    expect(element<HTMLButtonElement>(savePlan).disabled).toBeTrue();

    element<HTMLButtonElement>('.planner-side button').click();
    harness.detectChanges();
    const calculation = http.expectOne({method: 'POST', url: '/backend/data/teamTraining'});
    const request: TeamTrainingRequest = calculation.request.body;
    expect(request.iniWeek).toEqual({season: 90, week: 3, date: '2026-11-17'});
    expect(request.stages.map(stage => stage.duration)).toEqual([16]);
    expect(request.participations).toEqual([{stageId: 1, playerId: 42, participation: 100}]);
    const result: TeamTrainingResponse = {
      endWeek: {season: 91, week: 3, date: '2027-03-09'},
      weekPlayers: {16: [{...player, playmakerSkill: 9}]}
    };
    calculation.flush(result);
    harness.detectChanges();
    expect(element(projectedPlaymaking).textContent?.trim()).toBe('9');

    element<HTMLButtonElement>(savePlan).click();
    const save = http.expectOne({method: 'POST', url: '/backend/data/user-config'});
    const savedConfig: UserConfig = structuredClone(save.request.body);
    const savedPlanner = savedConfig.projects[0].planner;
    expect(savedPlanner?.trainingPlans.map(stage => stage.weeks)).toEqual([16]);
    expect(savedPlanner?.trainingPlanPercents).toEqual({42: [100]});
    expect(savedPlanner?.teamTrainingResponse).toEqual(result);
    save.flush(null);
    harness.detectChanges();
    expect(element<HTMLButtonElement>(savePlan).disabled).toBeTrue();

    await harness.navigateByUrl('/register');
    await harness.navigateByUrl('/home', HomeComponent);
    respondWithTeam({...teamData(), userConfig: savedConfig});
    element<HTMLButtonElement>(openPlanner).click();
    harness.detectChanges();
    await harness.fixture.whenStable();
    expect(harness.routeNativeElement?.querySelectorAll(stages).length).toBe(1);
    expect(Array.from(element(stages).querySelectorAll('option:checked'), option => option.textContent?.trim()))
      .toContain('16 (1 season)');
    expect(element(projectedPlaymaking).textContent?.trim()).toBe('9');
    expect(element<HTMLButtonElement>(savePlan).disabled).toBeTrue();
    http.expectNone('/backend/data/teamTraining');
  });
});
