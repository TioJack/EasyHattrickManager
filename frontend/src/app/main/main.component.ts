import {Component, Input, OnDestroy, OnInit} from '@angular/core';
import {PlayService, ViewMode} from '../services/play.service';
import {
  DataResponse,
  PlayerInfo,
  PlayerTrainingInfo,
  Project,
  ProjectTrainingPlanner,
  ProjectTrainingStage,
  StaffInfo,
  TeamExtendedInfo,
  TrainingInfo,
  UserConfig
} from '../services/model/data-response';
import {AsyncPipe, DatePipe, DecimalPipe, LowerCasePipe, NgForOf, NgIf} from '@angular/common';
import {PlayerCardComponent} from '../player-card/player-card.component';
import {PlayerTableComponent} from '../player-table/player-table.component';
import {StaffComponent} from '../staff/staff.component';
import {TrainingComponent} from '../training/training.component';
import {PlayerStatsComponent} from '../player-stats/player-stats.component';
import {PlayerCardCompactComponent} from '../player-card-compact/player-card-compact.component';
import {TranslatePipe, TranslateService} from '@ngx-translate/core';
import {FirstCapitalizePipe} from '../pipes/first-capitalize.pipe';
import {FormsModule} from '@angular/forms';
import {DEFAULT_DATE_FORMAT, trainingTypeColor} from '../constants/global.constant';
import {DataService} from '../services/data.service';
import {
  BestFormationCriteria,
  FormationRating,
  MatchDetail,
  StagePlayerParticipation,
  TeamTrainingPlayer,
  TeamTrainingFollowUpResponse,
  TeamTrainingProgressResponse,
  TeamTrainingRequest,
  TeamTrainingResponse,
  TrainingStage
} from '../services/model/team-training';
import {WeekInfo} from '../player/model/week-info';
import {SalaryPipe} from '../pipes/salary.pipe';
import {NumberSeparatorPipe} from '../pipes/number-separator.pipe';
import {UserConfigService} from '../services/user-config.service';
import {Subscription} from 'rxjs';
import {calculateSubskillHtms} from '../utils/htms';

const HATTRICK_DAYS_PER_YEAR = 112;

interface LineupPoint {
  x: number;
  y: number;
}

interface LineupTrap {
  id: string;
  points: LineupPoint[];
}

interface RatingZoneTrap {
  zoneId: string;
  labelKey: string;
  points: LineupPoint[];
}

interface LineupDirectionMarker {
  band: string;
  triangle: string;
}

interface FixedFormationOption {
  code: string;
  name: string;
}

interface HatStatsChartPoint {
  week: number;
  value: number;
  xPercent: number;
  yPercent: number;
  isPrime: boolean;
  isHover: boolean;
}

interface ViewerStageComparison {
  offsetWeek: number;
  season: number | null;
  week: number | null;
  date: string | null;
  expectedTypeId: number | null;
  expectedCoach: number | null;
  expectedAssistants: number | null;
  expectedIntensity: number | null;
  expectedStamina: number | null;
  actualTypeId: number | null;
  actualCoach: number | null;
  actualAssistants: number | null;
  actualIntensity: number | null;
  actualStamina: number | null;
  matches: boolean;
}

interface ViewerPlayerRow {
  initialPlayer: PlayerInfo;
  plannedPercents: number[];
  realPercents: Array<number | null>;
  plannedSeries: Array<number | null>;
  realSeries: Array<number | null>;
  maxHtms: number;
}

interface ViewerPlayerWindow {
  inclusionWeek: number;
  departureWeek: number | null;
}

interface ViewerTrainingSegment {
  startWeek: number;
  weeks: number;
  typeId: number;
  coach: number | null;
  assistants: number | null;
  intensity: number | null;
  stamina: number | null;
}

interface PlannerRequestState {
  customPlayers?: PlayerInfo[];
  iniWeek?: WeekInfo;
  trainingPlans: ProjectTrainingStage[];
  trainingPlanPercents: Record<number, number[]>;
  bestFormationCriteria: BestFormationCriteria;
  fixedFormationCode?: string | null;
  matchDetail: MatchDetail;
}

@Component({
  selector: 'app-main',
  standalone: true,
  imports: [
    NgForOf,
    NgIf,
    AsyncPipe,
    DatePipe,
    DecimalPipe,
    LowerCasePipe,
    PlayerCardComponent,
    PlayerTableComponent,
    StaffComponent,
    TrainingComponent,
    PlayerStatsComponent,
    PlayerCardCompactComponent,
    TranslatePipe,
    FirstCapitalizePipe,
    FormsModule,
    SalaryPipe,
    NumberSeparatorPipe
  ],
  templateUrl: './main.component.html',
  styleUrls: ['./main.component.scss']
})
export class MainComponent implements OnInit, OnDestroy {
  readonly playerListLayout$: PlayService['playerListLayout$'];
  @Input() dataResponse: DataResponse | null = null;
  players: PlayerInfo[] = [];
  basePlayers: PlayerInfo[] = [];
  customPlayers: PlayerInfo[] = [];
  editingCustomPlayerIds = new Set<number>();
  training: TrainingInfo | null = null;
  staff: StaffInfo | null = null;
  viewMode: ViewMode = 'players';
  trainingPlans: ProjectTrainingStage[] = [];
  trainingPlanPercents: Record<number, number[]> = {};
  newTrainingTypeId = 4;
  newTrainingWeeks = 16;
  newTrainingCoach = 0;
  newTrainingAssistants = 0;
  newTrainingIntensity = 0;
  newTrainingStamina = 0;
  durationOptions = Array.from({length: 160}, (_, i) => i + 1);
  trainerLevelOptions = [1, 2, 3, 4, 5];
  assistantOptions = Array.from({length: 11}, (_, i) => i);
  intensityOptions = Array.from({length: 101}, (_, i) => i);
  staminaOptions = Array.from({length: 101}, (_, i) => i);
  trainingTypes = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  trainingTypeColor = trainingTypeColor;
  autoRefreshBestFormation = false;
  bestFormationCriteria: BestFormationCriteria = 'HATSTATS';
  fixedFormationCode: string | null = null;
  matchDetail: MatchDetail = {
    tactic: 'NORMAL',
    teamAttitude: 'PIN',
    teamSpirit: 'CALM',
    teamSubSpirit: 0.5,
    teamConfidence: 'STRONG',
    teamSubConfidence: 0.5,
    sideMatch: 'AWAY',
    styleOfPlay: 0
  };
  bestFormationCriteriaOptions: BestFormationCriteria[] = [
    'HATSTATS',
    'DEFENSE',
    'MIDFIELD3',
    'ATTACK',
    'RIGHT_DEFENSE',
    'CENTRAL_DEFENSE',
    'LEFT_DEFENSE',
    'MIDFIELD',
    'RIGHT_ATTACK',
    'CENTRAL_ATTACK',
    'LEFT_ATTACK'
  ];
  fixedFormationOptions: FixedFormationOption[] = [
    {code: 'F_5_5_0_A', name: '5-5-0'},
    {code: 'F_5_4_1_A', name: '5-4-1'},
    {code: 'F_5_3_2_A', name: '5-3-2'},
    {code: 'F_5_2_3_A', name: '5-2-3'},
    {code: 'F_4_5_1_A', name: '4-5-1'},
    {code: 'F_4_4_2_A', name: '4-4-2'},
    {code: 'F_4_3_3_A', name: '4-3-3'},
    {code: 'F_3_5_2_A', name: '3-5-2'},
    {code: 'F_3_4_3_A', name: '3-4-3'},
    {code: 'F_2_5_3_A', name: '2-5-3'}
  ];
  tacticOptions: Array<MatchDetail['tactic']> = [
    'NORMAL',
    'PRESSING',
    'COUNTER_ATTACKS',
    'ATTACK_IN_THE_MIDDLE',
    'ATTACK_IN_WINGS',
    'PLAY_CREATIVELY',
    'LONG_SHOTS'
  ];
  teamAttitudeOptions: Array<MatchDetail['teamAttitude']> = ['PIC', 'PIN', 'MOTS'];
  teamSpiritOptions: Array<MatchDetail['teamSpirit']> = [
    'LIKE_THE_COLD_WAR',
    'MURDEROUS',
    'FURIOUS',
    'IRRITATED',
    'COMPOSED',
    'CALM',
    'CONTENT',
    'SATISFIED',
    'DELIRIOUS',
    'WALKING_ON_CLOUDS',
    'PARADISE_ON_EARTH'
  ];
  teamConfidenceOptions: Array<MatchDetail['teamConfidence']> = [
    'NON_EXISTENT',
    'DISASTROUS',
    'WRETCHED',
    'POOR',
    'DECENT',
    'STRONG',
    'WONDERFUL',
    'SLIGHTLY_EXAGGERATED',
    'EXAGGERATED',
    'COMPLETELY_EXAGGERATED'
  ];
  sideMatchOptions: Array<MatchDetail['sideMatch']> = ['HOME', 'AWAY_DERBY', 'AWAY'];
  styleOfPlayOptions = Array.from({length: 21}, (_, i) => -100 + (i * 10));
  subSpiritOptions = Array.from({length: 10}, (_, i) => Number((i / 10).toFixed(1)));
  readonly lineupTraps: LineupTrap[] = [
    {id: 't1', points: [{x: 285, y: 32}, {x: 364, y: 32}, {x: 366, y: 69}, {x: 283, y: 69}]},
    {id: 't2', points: [{x: 70, y: 90}, {x: 153, y: 90}, {x: 143, y: 143}, {x: 57, y: 143}]},
    {id: 't3', points: [{x: 190, y: 90}, {x: 272, y: 90}, {x: 269, y: 143}, {x: 182, y: 143}]},
    {id: 't4', points: [{x: 283, y: 90}, {x: 366, y: 90}, {x: 368, y: 143}, {x: 281, y: 143}]},
    {id: 't5', points: [{x: 377, y: 90}, {x: 460, y: 90}, {x: 467, y: 143}, {x: 380, y: 143}]},
    {id: 't6', points: [{x: 497, y: 90}, {x: 579, y: 90}, {x: 593, y: 143}, {x: 507, y: 143}]},
    {id: 't7', points: [{x: 50, y: 172}, {x: 137, y: 172}, {x: 126, y: 232}, {x: 36, y: 232}]},
    {id: 't8', points: [{x: 179, y: 172}, {x: 265, y: 172}, {x: 262, y: 232}, {x: 172, y: 232}]},
    {id: 't9', points: [{x: 281, y: 172}, {x: 368, y: 172}, {x: 370, y: 232}, {x: 279, y: 232}]},
    {id: 't10', points: [{x: 384, y: 172}, {x: 470, y: 172}, {x: 478, y: 232}, {x: 387, y: 232}]},
    {id: 't11', points: [{x: 514, y: 172}, {x: 600, y: 172}, {x: 614, y: 232}, {x: 524, y: 232}]},
    {id: 't12', points: [{x: 168, y: 259}, {x: 262, y: 259}, {x: 258, y: 323}, {x: 160, y: 323}]},
    {id: 't13', points: [{x: 278, y: 259}, {x: 372, y: 259}, {x: 374, y: 323}, {x: 275, y: 323}]},
    {id: 't14', points: [{x: 388, y: 259}, {x: 481, y: 259}, {x: 491, y: 323}, {x: 391, y: 323}]}
  ];
  readonly ratingZoneTraps: RatingZoneTrap[] = [
    {
      zoneId: 'RIGHT_DEFENSE',
      labelKey: 'ht.rating-sector-rightdefense',
      points: [{x: 120, y: 72}, {x: 240, y: 72}, {x: 233, y: 142}, {x: 103, y: 142}]
    },
    {
      zoneId: 'CENTRAL_DEFENSE',
      labelKey: 'ht.rating-sector-centraldefense',
      points: [{x: 249, y: 72}, {x: 400, y: 72}, {x: 406, y: 142}, {x: 243, y: 142}]
    },
    {
      zoneId: 'LEFT_DEFENSE',
      labelKey: 'ht.rating-sector-leftdefense',
      points: [{x: 410, y: 72}, {x: 530, y: 72}, {x: 547, y: 142}, {x: 416, y: 142}]
    },
    {
      zoneId: 'MIDFIELD',
      labelKey: 'ht.rating-sector-midfield',
      points: [{x: 101, y: 150}, {x: 549, y: 150}, {x: 567, y: 227}, {x: 82, y: 227}]
    },
    {
      zoneId: 'RIGHT_ATTACK',
      labelKey: 'ht.rating-sector-rightattack',
      points: [{x: 80, y: 238}, {x: 224, y: 238}, {x: 217, y: 310}, {x: 64, y: 310}]
    },
    {
      zoneId: 'CENTRAL_ATTACK',
      labelKey: 'ht.rating-sector-centralattack',
      points: [{x: 234, y: 238}, {x: 416, y: 238}, {x: 422, y: 310}, {x: 228, y: 310}]
    },
    {
      zoneId: 'LEFT_ATTACK',
      labelKey: 'ht.rating-sector-leftattack',
      points: [{x: 426, y: 238}, {x: 570, y: 238}, {x: 585, y: 310}, {x: 433, y: 310}]
    }
  ];
  teamTrainingResponse: TeamTrainingResponse | null = null;
  endWeekInfo: WeekInfo | null = null;
  userConfig: UserConfig | null = null;
  plannerResultByPlayerId: Record<number, PlayerInfo> = {};
  showPlannerPlayers = true;
  showPlannerRatings = true;
  isTeamTrainingLoading = false;
  teamTrainingProgressTotalWeeks = 0;
  teamTrainingProgressCalculatedWeeks = 0;
  teamTrainingProgressPercent = 0;
  private plannerRequestTimer: number | null = null;
  private scheduledCalculateBestFormation = false;
  private teamTrainingRequestToken = 0;
  private teamTrainingRequestSub: Subscription | null = null;
  private teamTrainingProgressSub: Subscription | null = null;
  private teamTrainingProgressTimer: number | null = null;
  private inFlightTeamTrainingRequestKey: string | null = null;
  private lastSuccessfulTeamTrainingRequestKey: string | null = null;
  private readonly plannerFallbackDate = new Date().toISOString();
  private latestResponseWeek: number | null = null;
  private plannerPlayersByWeek: Record<number, Record<number, PlayerInfo>> = {};
  private plannerHtmsByPlayerId: Record<number, Array<number | null>> = {};
  private plannerMaxHtmsByPlayerId: Record<number, number | null> = {};
  private plannerMaxHtmsRangesByPlayerId: Record<number, Array<{leftPercent: number; widthPercent: number}>> = {};
  private plannerPlayerWindowsByPlayerId: Record<number, {inclusionWeek: number; departureWeek: number | null}> = {};
  private hoverWeekByPlayerId: Record<number, number> = {};
  private hoverTimelinePercentByPlayerId: Record<number, number> = {};
  private viewerPlannedPlayersByWeek: Record<number, Record<number, PlayerInfo>> = {};
  private viewerRealPlayersByWeek: Record<number, Record<number, PlayerInfo>> = {};
  private viewerProjectedPlayersByWeek: Record<number, Record<number, PlayerInfo>> = {};
  viewerPlannedSegments: ViewerTrainingSegment[] = [];
  private viewerSelectedWeekByPlayerId: Record<number, number> = {};
  private viewerFollowUpResponse: TeamTrainingFollowUpResponse | null = null;
  private viewerFollowUpRequestToken = 0;
  private viewerFollowUpSub: Subscription | null = null;
  bestFormationTimelineHoverWeek: number | null = null;
  bestFormationTimelineHoverPercent: number | null = null;
  private selectedProject: Project | null = null;
  private selectedTeam: TeamExtendedInfo | null = null;
  private savedPlannerSignature = '';
  private hasRestoredPersistedTeamTraining = false;
  private readonly timelinePopupWidth = 240;
  private readonly lineupBandWidth = 8;
  private readonly lineupTriangleHeight = 11;
  viewerStageComparisons: ViewerStageComparison[] = [];
  viewerPlayerRows: ViewerPlayerRow[] = [];
  viewerCompletedWeeks = 0;
  viewerTotalWeeks = 0;
  viewerMismatchWeeks = 0;
  viewerHasSavedPlanner = false;
  isViewerLoading = false;
  private viewerPlannedPlayerWindowsByPlayerId: Record<number, ViewerPlayerWindow> = {};
  private viewerRealPlayerWindowsByPlayerId: Record<number, ViewerPlayerWindow> = {};
  private viewerRequestedPlayerWindowsByPlayerId: Record<number, ViewerPlayerWindow> = {};
  viewerSelectedWeek: number | null = null;
  private readonly roleTrapByRole: Record<string, string> = {
    KEEPER: 't1',
    LEFT_BACK: 't6',
    LEFT_CENTRAL_DEFENDER: 't5',
    MIDDLE_CENTRAL_DEFENDER: 't4',
    RIGHT_CENTRAL_DEFENDER: 't3',
    RIGHT_BACK: 't2',
    LEFT_WINGER: 't11',
    LEFT_INNER_MIDFIELD: 't10',
    MIDDLE_INNER_MIDFIELD: 't9',
    RIGHT_INNER_MIDFIELD: 't8',
    RIGHT_WINGER: 't7',
    LEFT_FORWARD: 't14',
    MIDDLE_FORWARD: 't13',
    RIGHT_FORWARD: 't12'
  };
  protected readonly DEFAULT_DATE_FORMAT = DEFAULT_DATE_FORMAT;

  constructor(
    private playService: PlayService,
    private dataService: DataService,
    private userConfigService: UserConfigService,
    private translateService: TranslateService
  ) {
    this.playerListLayout$ = this.playService.playerListLayout$;
  }

  ngOnInit(): void {
    this.ensureVisibleBestFormationCriteria();
    this.playService.players$.subscribe(players => {
      this.basePlayers = players;
      this.refreshPlayers();
      this.ensurePlayerPlans();
      this.updatePlannerUiState();
      if (this.trainingPlans.length > 0 && !this.hasRestoredPersistedTeamTraining) {
        this.scheduleTeamTrainingRequest();
      } else if (this.trainingPlans.length === 0) {
        this.plannerResultByPlayerId = {};
      }
    })
    this.playService.staff$.subscribe(staff => {
      this.staff = staff;
      this.newTrainingCoach = this.getDefaultCoach();
      this.newTrainingAssistants = this.getDefaultAssistants();
      if (this.trainingPlans.length > 0 && !this.hasRestoredPersistedTeamTraining) {
        this.scheduleTeamTrainingRequest();
      }
    });
    this.playService.training$.subscribe(training => {
      this.training = training;
      const trainingType = this.training?.trainingType;
      if (trainingType !== undefined && this.trainingTypes.includes(trainingType)) {
        this.newTrainingTypeId = trainingType;
      }
      this.newTrainingIntensity = this.training?.trainingLevel ?? 0;
      this.newTrainingStamina = this.training?.staminaTrainingPart ?? 0;
      if (this.trainingPlans.length > 0 && !this.hasRestoredPersistedTeamTraining) {
        this.scheduleTeamTrainingRequest();
      }
    });
    this.playService.selectedTeam$.subscribe(team => {
      this.selectedTeam = team;
      this.rebuildViewerState();
    });
    this.playService.viewMode$.subscribe(mode => {
      const modeChanged = this.viewMode !== mode;
      this.viewMode = mode;
      this.refreshPlayers();
      this.ensurePlayerPlans();
      if (mode === 'training-planner' && modeChanged) {
        this.activatePlannerForCurrentProject();
      }
      if (mode === 'training-plan-viewer') {
        this.rebuildViewerState();
      }
    });
    this.playService.selectedProject$.subscribe(project => {
      const projectChanged = !this.isSameProject(project, this.selectedProject);
      if (projectChanged) {
        this.resetPlannerState();
      }
      this.selectedProject = project;
      this.viewerHasSavedPlanner = !!project?.planner?.trainingPlans?.length;
      this.rebuildViewerState();
      if (projectChanged && project && this.viewMode === 'training-planner') {
        this.activatePlannerForCurrentProject();
      }
    });
    this.playService.plannerSaveRequest$.subscribe(() => {
      this.savePlannerState();
    });
    this.playService.plannerClearRequest$.subscribe(() => {
      this.clearPlannerState();
    });
    this.playService.plannerReloadRequest$.subscribe(() => {
      if (this.viewMode === 'training-planner') {
        this.activatePlannerForCurrentProject();
      }
      if (this.viewMode === 'training-plan-viewer') {
        this.rebuildViewerState();
      }
    });
    this.userConfigService.userConfig$.subscribe(config => {
      this.userConfig = config;
    });
  }

  ngOnDestroy(): void {
    this.teamTrainingRequestSub?.unsubscribe();
    this.teamTrainingRequestSub = null;
    this.viewerFollowUpSub?.unsubscribe();
    this.viewerFollowUpSub = null;
    this.stopTeamTrainingProgressPolling(true);
    if (this.plannerRequestTimer !== null) {
      clearTimeout(this.plannerRequestTimer);
      this.plannerRequestTimer = null;
    }
  }

  addTrainingPlan(): void {
    const weeks = Math.max(1, Math.trunc(this.newTrainingWeeks || 0));
    const coach = Math.max(1, Math.trunc(this.newTrainingCoach || 1));
    const assistants = Math.max(0, Math.trunc(this.newTrainingAssistants || 0));
    const intensity = Math.max(0, Math.trunc(this.newTrainingIntensity || 0));
    const stamina = Math.max(0, Math.trunc(this.newTrainingStamina || 0));
    if (!Number.isFinite(weeks) || weeks <= 0) {
      return;
    }
    this.trainingPlans.push({
      typeId: this.newTrainingTypeId,
      weeks,
      coach,
      assistants,
      intensity,
      stamina
    });
    this.refreshPlayers();
    const stageIndex = this.trainingPlans.length - 1;
    this.applyDefaultParticipationForStage(stageIndex, this.newTrainingTypeId);
    this.updatePlannerUiState();
    this.requestTeamTraining();
  }

  getTotalTrainingWeeks(): number {
    return this.trainingPlans.reduce((sum, plan) => sum + (plan.weeks || 0), 0);
  }

  getTotalTrainingSeasons(): number {
    return this.getTotalTrainingWeeks() / 16;
  }

  getTotalWagesPaid(): number {
    const weeks = this.teamTrainingResponse?.weekPlayers;
    if (!weeks) {
      return 0;
    }
    let total = 0;
    for (const players of Object.values(weeks)) {
      for (const player of players) {
        total += player.salary ?? 0;
      }
    }
    return total;
  }

  removeTrainingPlan(index: number): void {
    if (index < 0 || index >= this.trainingPlans.length) {
      return;
    }
    this.trainingPlans.splice(index, 1);
    this.refreshPlayers();
    for (const playerId of Object.keys(this.trainingPlanPercents)) {
      const percents = this.trainingPlanPercents[Number(playerId)];
      if (percents) {
        percents.splice(index, 1);
      }
    }
    this.updatePlannerUiState();
    this.requestTeamTraining();
  }

  moveTrainingPlan(index: number, delta: number): void {
    const targetIndex = index + delta;
    if (index < 0 || targetIndex < 0 || index >= this.trainingPlans.length || targetIndex >= this.trainingPlans.length) {
      return;
    }
    const [stage] = this.trainingPlans.splice(index, 1);
    this.trainingPlans.splice(targetIndex, 0, stage);
    for (const playerId of Object.keys(this.trainingPlanPercents)) {
      const percents = this.trainingPlanPercents[Number(playerId)];
      if (percents) {
        const [percent] = percents.splice(index, 1);
        percents.splice(targetIndex, 0, percent ?? 100);
      }
    }
    this.updatePlannerUiState();
    this.requestTeamTraining();
  }

  onStageUpdated(): void {
    this.refreshPlayers();
    this.ensurePlayerPlans();
    this.updatePlannerUiState();
    this.scheduleTeamTrainingRequest();
  }

  onStageLoadUpdated(): void {
    this.updatePlannerUiState();
    this.scheduleTeamTrainingRequest(true);
  }

  onStageTypeChanged(index: number): void {
    const plan = this.trainingPlans[index];
    if (!plan) {
      return;
    }
    this.applyDefaultParticipationForStage(index, plan.typeId);
    this.updatePlannerUiState();
    this.scheduleTeamTrainingRequest();
  }

  get totalTrainingWeeks(): number {
    return this.trainingPlans.reduce((sum, plan) => sum + plan.weeks, 0);
  }

  getPlanPercent(playerId: number, index: number): number {
    return this.trainingPlanPercents[playerId]?.[index] ?? 100;
  }

  getMaxPlanPercent(index: number): number {
    return this.trainingPlans[index]?.typeId === 2 ? 125 : 100;
  }

  isPlanStageActive(playerId: number, index: number): boolean {
    const playerWindow = this.plannerPlayerWindowsByPlayerId[playerId];
    if (!playerWindow) {
      return true;
    }
    const stageRange = this.getStageWeekRange(index);
    if (!stageRange) {
      return true;
    }
    if (stageRange.endWeek < playerWindow.inclusionWeek) {
      return false;
    }
    if (playerWindow.departureWeek != null && stageRange.startWeek > playerWindow.departureWeek) {
      return false;
    }
    return true;
  }

  getPlanStageState(playerId: number, index: number): 'active' | 'inactive' | 'partial' {
    const leadingMask = this.getPlanStageLeadingMask(playerId, index);
    const trailingMask = this.getPlanStageTrailingMask(playerId, index);
    if (!this.isPlanStageActive(playerId, index)) {
      return 'inactive';
    }
    if ((leadingMask && leadingMask.widthPercent > 0) || (trailingMask && trailingMask.widthPercent > 0)) {
      return 'partial';
    }
    return 'active';
  }

  getPlanStageHint(playerId: number, index: number): string {
    const playerWindow = this.plannerPlayerWindowsByPlayerId[playerId];
    const stageRange = this.getStageWeekRange(index);
    if (!playerWindow || !stageRange) {
      return '';
    }
    if (stageRange.endWeek < playerWindow.inclusionWeek) {
      return `Fuera hasta S${playerWindow.inclusionWeek}`;
    }
    if (playerWindow.departureWeek != null && stageRange.startWeek > playerWindow.departureWeek) {
      return `Fuera desde S${playerWindow.departureWeek + 1}`;
    }
    if (playerWindow.inclusionWeek > stageRange.startWeek && playerWindow.inclusionWeek <= stageRange.endWeek) {
      return `Entra S${playerWindow.inclusionWeek}`;
    }
    if (playerWindow.departureWeek != null && playerWindow.departureWeek >= stageRange.startWeek && playerWindow.departureWeek < stageRange.endWeek) {
      return `Sale S${playerWindow.departureWeek + 1}`;
    }
    return '';
  }

  getPlannerPlayerWindowLabel(playerId: number): string {
    const playerWindow = this.plannerPlayerWindowsByPlayerId[playerId];
    if (!playerWindow) {
      return 'Activo: todo el plan';
    }
    if (playerWindow.departureWeek == null) {
      return playerWindow.inclusionWeek <= 1
        ? 'Activo: todo el plan'
        : `Activo: desde S${playerWindow.inclusionWeek}`;
    }
    if (playerWindow.inclusionWeek <= 1) {
      return `Activo: hasta S${playerWindow.departureWeek}`;
    }
    return `Activo: S${playerWindow.inclusionWeek}-S${playerWindow.departureWeek}`;
  }

  getPlanStageLeadingMask(playerId: number, index: number): {widthPercent: number} | null {
    const playerWindow = this.plannerPlayerWindowsByPlayerId[playerId];
    const stageRange = this.getStageWeekRange(index);
    if (!playerWindow || !stageRange) {
      return null;
    }
    if (playerWindow.inclusionWeek <= stageRange.startWeek) {
      return null;
    }
    if (playerWindow.inclusionWeek > stageRange.endWeek) {
      return {widthPercent: 100};
    }
    const inactiveWeeks = playerWindow.inclusionWeek - stageRange.startWeek;
    const stageWeeks = stageRange.endWeek - stageRange.startWeek + 1;
    return {
      widthPercent: (inactiveWeeks / stageWeeks) * 100
    };
  }

  getPlanStageTrailingMask(playerId: number, index: number): {leftPercent: number; widthPercent: number} | null {
    const playerWindow = this.plannerPlayerWindowsByPlayerId[playerId];
    const stageRange = this.getStageWeekRange(index);
    if (!playerWindow || !stageRange || playerWindow.departureWeek == null) {
      return null;
    }
    if (playerWindow.departureWeek >= stageRange.endWeek) {
      return null;
    }
    if (playerWindow.departureWeek < stageRange.startWeek) {
      return {leftPercent: 0, widthPercent: 100};
    }
    const stageWeeks = stageRange.endWeek - stageRange.startWeek + 1;
    const inactiveWeeks = stageRange.endWeek - playerWindow.departureWeek;
    return {
      leftPercent: ((playerWindow.departureWeek - stageRange.startWeek + 1) / stageWeeks) * 100,
      widthPercent: (inactiveWeeks / stageWeeks) * 100
    };
  }

  setPlanPercent(playerId: number, index: number, value: number): void {
    if (!this.trainingPlanPercents[playerId]) {
      this.trainingPlanPercents[playerId] = [];
    }
    this.trainingPlanPercents[playerId][index] = Math.max(0, Math.min(this.getMaxPlanPercent(index), Number(value)));
  }

  onPlanPercentCommit(): void {
    this.updatePlannerUiState();
    this.scheduleTeamTrainingRequest();
  }

  onRatingsInputChanged(): void {
    this.ensureVisibleBestFormationCriteria();
    this.updatePlannerUiState();
    if (this.autoRefreshBestFormation) {
      this.scheduleTeamTrainingRequest(true);
    }
  }

  onAutoRefreshBestFormationChanged(): void {
    this.updatePlannerUiState();
    if (this.autoRefreshBestFormation) {
      this.scheduleTeamTrainingRequest(true);
    }
  }

  calculateBestFormationOnDemand(): void {
    this.ensureVisibleBestFormationCriteria();
    this.requestTeamTraining(true);
  }

  private ensurePlayerPlans(): void {
    for (const player of this.players) {
      const current = this.trainingPlanPercents[player.id] ?? [];
      const next = [...current];
      while (next.length < this.trainingPlans.length) {
        next.push(100);
      }
      this.trainingPlanPercents[player.id] = next;
    }
  }

  private applyDefaultParticipationForStage(stageIndex: number, typeId: number): void {
    this.players.forEach((player, index) => {
      if (!this.trainingPlanPercents[player.id]) {
        this.trainingPlanPercents[player.id] = [];
      }
      this.trainingPlanPercents[player.id][stageIndex] = this.getDefaultParticipationValue(typeId, index);
    });
  }

  private getDefaultParticipationValue(typeId: number, playerIndex: number): number {
    switch (typeId) {
      case 2: // SET_PIECES
        return playerIndex < 4 ? 125 : (playerIndex < 22 ? 100 : 0);
      case 3: // DEFENDING
        return playerIndex < 10 ? 100 : 0;
      case 4: // SCORING
        return playerIndex < 6 ? 100 : 0;
      case 5: // WINGER
        return playerIndex < 4 ? 100 : (playerIndex < 8 ? 50 : 0);
      case 6: // SCORING_SET_PIECES
        return playerIndex < 22 ? 100 : 0;
      case 7: // PASSING
        return playerIndex < 16 ? 100 : 0;
      case 8: // PLAY_MAKING
        return playerIndex < 6 ? 100 : (playerIndex < 10 ? 50 : 0);
      case 9: // GOALKEEPING
        return playerIndex < 2 ? 100 : 0;
      case 10: // PASSING_EXTENSIVE
        return playerIndex < 20 ? 100 : 0;
      case 11: // DEFENDING_EXTENSIVE
        return playerIndex < 22 ? 100 : 0;
      case 12: // WINGER_EXTENSIVE
        return playerIndex < 10 ? 100 : 0;
      default:
        return 0;
    }
  }

  getTrainingTextColor(typeId: number): string {
    const hex = trainingTypeColor(typeId).replace('#', '');
    if (hex.length !== 6) {
      return '#fff';
    }
    const r = parseInt(hex.slice(0, 2), 16) / 255;
    const g = parseInt(hex.slice(2, 4), 16) / 255;
    const b = parseInt(hex.slice(4, 6), 16) / 255;
    const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    return luminance > 0.6 ? '#1f2937' : '#fff';
  }

  togglePlannerPlayers(): void {
    this.showPlannerPlayers = !this.showPlannerPlayers;
  }

  addCustomPlayer(): void {
    const id = Math.min(0, ...this.customPlayers.map(player => player.id)) - 1;
    let ordinal = -id;
    let suffix = '';
    while (ordinal > 0) {
      ordinal--;
      suffix = String.fromCharCode(65 + ordinal % 26) + suffix;
      ordinal = Math.floor(ordinal / 26);
    }
    const player: PlayerInfo = {
      id, firstName: this.translateService.instant('ehm.custom-player-name', {suffix}), nickName: '', lastName: '',
      age: 17, ageDays: 0, specialty: 0, countryId: 0,
      agreeability: 0, aggressiveness: 0, honesty: 0, arrivalDate: this.getCurrentWeekInfo().date,
      tsi: 0, playerForm: 7, experience: 1, loyalty: 1, motherClubBonus: false, leadership: 1,
      salary: 0, transferListed: false, cards: 0, injuryLevel: -1,
      staminaSkill: 5, keeperSkill: 1, defenderSkill: 5, playmakerSkill: 5,
      wingerSkill: 5, passingSkill: 5, scorerSkill: 5, setPiecesSkill: 1,
      htms: 0, htms28: 0, playerCategoryId: 0, changes: {},
      playerTraining: {keeper: 0, defender: 0, playmaker: 0, winger: 0, passing: 0, scorer: 0, setPieces: 0}
    };
    this.customPlayers = [...this.customPlayers, player];
    this.editingCustomPlayerIds.add(id);
    this.showPlannerPlayers = true;
    this.refreshPlayers();
    this.players = [player, ...this.players.filter(existing => existing.id !== id)];
    this.ensurePlayerPlans();
    this.updatePlannerUiState();
    window.setTimeout(() => {
      const card = document.getElementById(`planner-player-${id}`);
      card?.scrollIntoView({behavior: 'smooth', block: 'nearest'});
      card?.querySelector<HTMLInputElement>('input')?.focus({preventScroll: true});
    });
  }

  editCustomPlayer(playerId: number): void {
    this.editingCustomPlayerIds.add(playerId);
    this.updatePlannerUiState();
  }

  saveCustomPlayer(player: PlayerInfo): void {
    const currentWeek = this.playService.getCurrentWeekInfo();
    if (player.inclusionAge != null && !player.ageReference && currentWeek) {
      const {season, week} = currentWeek;
      player = {...player, ageReference: {season, week}};
    }
    this.customPlayers = this.customPlayers.map(existing => existing.id === player.id ? player : existing);
    this.editingCustomPlayerIds.delete(player.id);
    this.refreshPlayers();
    this.ensurePlayerPlans();
    this.updatePlannerUiState();
    this.scheduleTeamTrainingRequest();
  }

  deleteCustomPlayer(playerId: number): void {
    const player = this.customPlayers.find(player => player.id === playerId);
    if (!player) {
      return;
    }
    const name = [player.firstName, player.nickName ? `'${player.nickName}'` : '', player.lastName]
      .filter(Boolean).join(' ').trim();
    if (!window.confirm(this.translateService.instant('ehm.confirm-delete-custom-player', {name}))) {
      return;
    }
    this.customPlayers = this.customPlayers.filter(player => player.id !== playerId);
    this.editingCustomPlayerIds.delete(playerId);
    delete this.trainingPlanPercents[playerId];
    delete this.hoverWeekByPlayerId[playerId];
    delete this.hoverTimelinePercentByPlayerId[playerId];
    this.teamTrainingRequestSub?.unsubscribe();
    this.teamTrainingRequestSub = null;
    this.teamTrainingRequestToken++;
    this.stopTeamTrainingProgressPolling(true);
    this.inFlightTeamTrainingRequestKey = null;
    this.lastSuccessfulTeamTrainingRequestKey = null;
    this.isTeamTrainingLoading = false;
    this.hasRestoredPersistedTeamTraining = false;
    this.teamTrainingResponse = null;
    this.endWeekInfo = null;
    this.latestResponseWeek = null;
    this.plannerResultByPlayerId = {};
    this.resetPlannerCaches();
    this.onBestFormationTimelineLeave();
    this.refreshPlayers();
    this.updatePlannerUiState();
    this.scheduleTeamTrainingRequest();
  }

  togglePlannerRatings(): void {
    this.showPlannerRatings = !this.showPlannerRatings;
  }

  private requestTeamTraining(calculateBestFormation = this.autoRefreshBestFormation): void {
    this.hasRestoredPersistedTeamTraining = false;
    if (!this.players.length || !this.trainingPlans.length) {
      this.teamTrainingRequestSub?.unsubscribe();
      this.teamTrainingRequestSub = null;
      this.stopTeamTrainingProgressPolling(true);
      this.inFlightTeamTrainingRequestKey = null;
      this.isTeamTrainingLoading = false;
      return;
    }
    const request = this.buildTeamTrainingRequest(calculateBestFormation);
    if (!request) {
      this.teamTrainingRequestSub?.unsubscribe();
      this.teamTrainingRequestSub = null;
      this.stopTeamTrainingProgressPolling(true);
      this.inFlightTeamTrainingRequestKey = null;
      this.isTeamTrainingLoading = false;
      return;
    }
    const requestKey = this.buildTeamTrainingRequestKey(request);
    if (requestKey === this.inFlightTeamTrainingRequestKey || requestKey === this.lastSuccessfulTeamTrainingRequestKey) {
      return;
    }
    const requestToken = ++this.teamTrainingRequestToken;
    this.inFlightTeamTrainingRequestKey = requestKey;
    this.isTeamTrainingLoading = true;
    this.startTeamTrainingProgressPolling(request);
    this.teamTrainingRequestSub = this.dataService.teamTraining(request).subscribe({
      next: response => {
        if (requestToken !== this.teamTrainingRequestToken) {
          return;
        }
        this.lastSuccessfulTeamTrainingRequestKey = requestKey;
        this.inFlightTeamTrainingRequestKey = null;
        this.teamTrainingRequestSub = null;
        this.applyTeamTrainingResponse(response, request.iniWeek);
        this.stopTeamTrainingProgressPolling(false);
        this.isTeamTrainingLoading = false;
      },
      error: error => {
        if (requestToken !== this.teamTrainingRequestToken) {
          return;
        }
        this.inFlightTeamTrainingRequestKey = null;
        this.teamTrainingRequestSub = null;
        console.error('teamTraining request failed', error);
        this.plannerResultByPlayerId = {};
        this.latestResponseWeek = null;
        this.endWeekInfo = null;
        this.resetPlannerCaches();
        this.onBestFormationTimelineLeave();
        this.stopTeamTrainingProgressPolling(true);
        this.isTeamTrainingLoading = false;
      }
    });
  }

  private scheduleTeamTrainingRequest(calculateBestFormation = this.autoRefreshBestFormation): void {
    this.scheduledCalculateBestFormation = this.scheduledCalculateBestFormation || calculateBestFormation;
    if (this.plannerRequestTimer !== null) {
      clearTimeout(this.plannerRequestTimer);
    }
    this.plannerRequestTimer = window.setTimeout(() => {
      this.plannerRequestTimer = null;
      const shouldCalculateBestFormation = this.scheduledCalculateBestFormation;
      this.scheduledCalculateBestFormation = false;
      this.requestTeamTraining(shouldCalculateBestFormation);
    }, 250);
  }

  private resetPlannerState(): void {
    if (this.plannerRequestTimer !== null) {
      clearTimeout(this.plannerRequestTimer);
      this.plannerRequestTimer = null;
    }
    this.scheduledCalculateBestFormation = false;
    this.teamTrainingRequestSub?.unsubscribe();
    this.teamTrainingRequestSub = null;
    this.stopTeamTrainingProgressPolling(true);
    this.teamTrainingRequestToken++;
    this.inFlightTeamTrainingRequestKey = null;
    this.lastSuccessfulTeamTrainingRequestKey = null;
    this.isTeamTrainingLoading = false;
    this.trainingPlans = [];
    this.trainingPlanPercents = {};
    this.customPlayers = [];
    this.editingCustomPlayerIds.clear();
    this.refreshPlayers();
    this.autoRefreshBestFormation = false;
    this.bestFormationCriteria = 'HATSTATS';
    this.fixedFormationCode = null;
    this.matchDetail = this.createDefaultMatchDetail();
    this.teamTrainingResponse = null;
    this.endWeekInfo = null;
    this.plannerResultByPlayerId = {};
    this.latestResponseWeek = null;
    this.resetPlannerCaches();
    this.hoverWeekByPlayerId = {};
    this.hoverTimelinePercentByPlayerId = {};
    this.hasRestoredPersistedTeamTraining = false;
    this.savedPlannerSignature = this.getPlannerSignature(null);
    this.playService.setPlannerDirty(false);
    this.playService.setPlannerCanSave(false);
    this.playService.setPlannerCanClear(false);
    this.onBestFormationTimelineLeave();
  }

  private loadPlannerState(project: Project): void {
    const planner = project.planner;
    if (!planner) {
      return;
    }
    if (planner.iniSeason != null && planner.iniWeek != null) {
      this.playService.goToSeasonAndWeek(planner.iniSeason, planner.iniWeek);
    }
    this.trainingPlans = JSON.parse(JSON.stringify(planner.trainingPlans ?? [])) as ProjectTrainingStage[];
    this.customPlayers = structuredClone(planner.customPlayers ?? []);
    this.trainingPlanPercents = JSON.parse(JSON.stringify(planner.trainingPlanPercents ?? {})) as Record<number, number[]>;
    this.autoRefreshBestFormation = planner.autoRefreshBestFormation ?? false;
    this.bestFormationCriteria = planner.bestFormationCriteria ?? 'HATSTATS';
    this.fixedFormationCode = planner.fixedFormationCode ?? null;
    this.matchDetail = planner.matchDetail
      ? JSON.parse(JSON.stringify(planner.matchDetail)) as MatchDetail
      : this.createDefaultMatchDetail();
    this.ensureVisibleBestFormationCriteria();
    this.refreshPlayers();
    this.ensurePlayerPlans();
    this.savedPlannerSignature = this.getPlannerSignature(planner ?? null);
    this.updatePlannerUiState();
    if (!this.restorePersistedTeamTraining(planner) && this.players.length > 0 && this.trainingPlans.length > 0) {
      this.scheduleTeamTrainingRequest(this.autoRefreshBestFormation);
    }
  }

  private activatePlannerForCurrentProject(): void {
    this.resetPlannerState();
    if (this.selectedProject) {
      this.loadPlannerState(this.selectedProject);
    }
  }

  private savePlannerState(): void {
    if (!this.selectedProject) {
      return;
    }
    if (!this.canSavePlannerState()) {
      this.updatePlannerUiState();
      return;
    }
    const currentConfig = this.userConfigService.getUserConfig();
    if (!currentConfig) {
      return;
    }
    const activeProject = currentConfig.projects.find(project =>
      project.name === this.selectedProject?.name && project.teamId === this.selectedProject?.teamId
    );
    if (!activeProject) {
      return;
    }
    const plannerState = this.buildProjectPlannerState();
    activeProject.planner = this.isPlannerEmpty(plannerState) ? undefined : plannerState;
    const updatedConfig = {...currentConfig};
    this.userConfigService.setUserConfig(updatedConfig);
    this.userConfigService.saveUserConfig(updatedConfig);
    this.savedPlannerSignature = this.getPlannerSignature(activeProject.planner ?? null);
    this.playService.updateSelectedProject(activeProject);
    this.updatePlannerUiState();
  }

  private clearPlannerState(): void {
    const currentConfig = this.userConfigService.getUserConfig();
    const activeProject = currentConfig?.projects.find(project =>
      project.name === this.selectedProject?.name && project.teamId === this.selectedProject?.teamId
    );
    const preservedPlannerFilter = activeProject?.planner?.filter
      ? JSON.parse(JSON.stringify(activeProject.planner.filter))
      : undefined;
    const preservedPlannerSort = activeProject?.planner?.sort
      ? JSON.parse(JSON.stringify(activeProject.planner.sort))
      : undefined;
    if (this.plannerRequestTimer !== null) {
      clearTimeout(this.plannerRequestTimer);
      this.plannerRequestTimer = null;
    }
    this.scheduledCalculateBestFormation = false;
    this.trainingPlans = [];
    this.trainingPlanPercents = {};
    this.customPlayers = [];
    this.editingCustomPlayerIds.clear();
    this.refreshPlayers();
    this.autoRefreshBestFormation = false;
    this.bestFormationCriteria = 'HATSTATS';
    this.fixedFormationCode = null;
    this.matchDetail = this.createDefaultMatchDetail();
    this.ensureVisibleBestFormationCriteria();
    this.teamTrainingResponse = null;
    this.endWeekInfo = null;
    this.plannerResultByPlayerId = {};
    this.latestResponseWeek = null;
    this.resetPlannerCaches();
    this.hoverWeekByPlayerId = {};
    this.hoverTimelinePercentByPlayerId = {};
    this.hasRestoredPersistedTeamTraining = false;
    this.onBestFormationTimelineLeave();
    this.teamTrainingRequestSub?.unsubscribe();
    this.teamTrainingRequestSub = null;
    this.stopTeamTrainingProgressPolling(true);
    this.inFlightTeamTrainingRequestKey = null;
    this.lastSuccessfulTeamTrainingRequestKey = null;
    this.isTeamTrainingLoading = false;
    if (activeProject && currentConfig) {
      activeProject.planner = preservedPlannerFilter || preservedPlannerSort
        ? {
            trainingPlans: [],
            trainingPlanPercents: {},
            autoRefreshBestFormation: false,
            bestFormationCriteria: 'HATSTATS',
            matchDetail: this.createDefaultMatchDetail(),
            ...(preservedPlannerFilter ? {filter: preservedPlannerFilter} : {}),
            ...(preservedPlannerSort ? {sort: preservedPlannerSort} : {})
          }
        : undefined;
      const updatedConfig = {...currentConfig};
      this.userConfigService.setUserConfig(updatedConfig);
      this.userConfigService.saveUserConfig(updatedConfig);
      this.savedPlannerSignature = this.getPlannerSignature(null);
      this.playService.updateSelectedProject(activeProject);
    }
    this.updatePlannerUiState();
  }

  private buildProjectPlannerState(): ProjectTrainingPlanner {
    const currentWeekInfo = this.playService.getCurrentWeekInfo();
    const hasTrainingPlans = this.trainingPlans.length > 0;
    const persistedPlanner = this.selectedProject?.planner;
    return {
      iniSeason: hasTrainingPlans ? (currentWeekInfo?.season ?? this.selectedProject?.iniSeason) : undefined,
      iniWeek: hasTrainingPlans ? (currentWeekInfo?.week ?? this.selectedProject?.iniWeek) : undefined,
      filter: persistedPlanner?.filter ? JSON.parse(JSON.stringify(persistedPlanner.filter)) : undefined,
      sort: persistedPlanner?.sort ? JSON.parse(JSON.stringify(persistedPlanner.sort)) : undefined,
      trainingPlans: JSON.parse(JSON.stringify(this.trainingPlans)) as ProjectTrainingStage[],
      customPlayers: structuredClone(this.customPlayers),
      trainingPlanPercents: JSON.parse(JSON.stringify(this.trainingPlanPercents)) as Record<number, number[]>,
      autoRefreshBestFormation: this.autoRefreshBestFormation,
      bestFormationCriteria: this.bestFormationCriteria,
      fixedFormationCode: this.fixedFormationCode,
      matchDetail: JSON.parse(JSON.stringify(this.matchDetail)) as MatchDetail,
      ...this.buildPersistedTeamTrainingState()
    };
  }

  private buildPersistedTeamTrainingState(): Pick<ProjectTrainingPlanner, 'teamTrainingResponse'> {
    const request = this.buildTeamTrainingRequest(this.autoRefreshBestFormation);
    if (!request || !this.teamTrainingResponse || this.buildTeamTrainingRequestKey(request) !== this.lastSuccessfulTeamTrainingRequestKey) {
      return {};
    }
    return {
      teamTrainingResponse: JSON.parse(JSON.stringify(this.teamTrainingResponse)) as TeamTrainingResponse
    };
  }

  private isSameProject(projectA: Project | null, projectB: Project | null): boolean {
    return projectA?.name === projectB?.name && projectA?.teamId === projectB?.teamId;
  }

  private updatePlannerUiState(): void {
    const plannerState = this.buildProjectPlannerState();
    this.playService.setPlannerCanSave(this.canSavePlannerState());
    this.playService.setPlannerDirty(this.editingCustomPlayerIds.size > 0 || this.getPlannerSignature(plannerState) !== this.savedPlannerSignature);
    this.playService.setPlannerCanClear(!this.isPlannerEmpty(plannerState));
  }

  private canSavePlannerState(): boolean {
    return this.editingCustomPlayerIds.size === 0
      && (this.trainingPlans.length > 0 || this.customPlayers.length > 0
        || !!this.selectedProject?.planner?.customPlayers?.length);
  }

  private isPlannerEmpty(planner: ProjectTrainingPlanner | null): boolean {
    if (!planner) {
      return true;
    }
    return this.getPlannerSignature(planner) === this.getPlannerSignature(null);
  }

  private getPlannerSignature(planner: ProjectTrainingPlanner | null): string {
    const plannerState = planner ?? {
      iniSeason: null,
      iniWeek: null,
      trainingPlans: [],
      customPlayers: [],
      trainingPlanPercents: {},
      autoRefreshBestFormation: false,
      bestFormationCriteria: 'HATSTATS' as BestFormationCriteria,
      fixedFormationCode: null,
      matchDetail: this.createDefaultMatchDetail()
    };
    const trainingPlanPercents = (plannerState.trainingPlanPercents ?? {}) as Record<number, number[]>;
    const sortedPercents = Object.keys(trainingPlanPercents)
      .sort((a, b) => Number(a) - Number(b))
      .reduce<Record<number, number[]>>((acc, playerId) => {
        acc[Number(playerId)] = [...(trainingPlanPercents[Number(playerId)] ?? [])];
        return acc;
      }, {});
    return JSON.stringify({
      iniSeason: plannerState.iniSeason ?? null,
      iniWeek: plannerState.iniWeek ?? null,
      trainingPlans: plannerState.trainingPlans ?? [],
      customPlayers: plannerState.customPlayers ?? [],
      trainingPlanPercents: sortedPercents,
      autoRefreshBestFormation: plannerState.autoRefreshBestFormation ?? false,
      bestFormationCriteria: plannerState.bestFormationCriteria ?? 'HATSTATS',
      fixedFormationCode: plannerState.fixedFormationCode ?? null,
      matchDetail: plannerState.matchDetail ?? this.createDefaultMatchDetail()
    });
  }

  private createDefaultMatchDetail(): MatchDetail {
    return {
      tactic: 'NORMAL',
      teamAttitude: 'PIN',
      teamSpirit: 'CALM',
      teamSubSpirit: 0.5,
      teamConfidence: 'STRONG',
      teamSubConfidence: 0.5,
      sideMatch: 'AWAY',
      styleOfPlay: 0
    };
  }

  private buildTeamTrainingRequest(calculateBestFormation: boolean, plannerState?: PlannerRequestState): TeamTrainingRequest | null {
    const trainingPlans = plannerState?.trainingPlans ?? this.trainingPlans;
    const trainingPlanPercents = plannerState?.trainingPlanPercents ?? this.trainingPlanPercents;
    const iniWeek = plannerState?.iniWeek ?? this.getCurrentWeekInfo();
    const stages: TrainingStage[] = trainingPlans.map((plan, index) => {
      const training = this.mapTrainingTypeToStage(plan.typeId);
      return {
        id: index + 1,
        duration: plan.weeks,
        coach: plan.coach,
        assistants: plan.assistants,
        intensity: plan.intensity,
        stamina: plan.stamina,
        training
      };
    });

    const players = this.getPlannerTrainingPlayers(iniWeek, trainingPlans, plannerState?.customPlayers ?? this.customPlayers);
    this.syncPlannerPlayerWindows(players);

    const participations: StagePlayerParticipation[] = [];
    players.forEach((teamTrainingPlayer, playerIndex) => {
      const player = teamTrainingPlayer.player;
      const percents = trainingPlanPercents[player.id] ?? this.getDefaultParticipationValues(playerIndex, trainingPlans);
      for (let i = 0; i < trainingPlans.length; i++) {
        participations.push({
          stageId: i + 1,
          playerId: player.id,
          participation: percents[i] ?? 100
        });
      }
    });

    return {
      iniWeek,
      players,
      stages,
      participations,
      calculateBestFormation,
      bestFormationCriteria: plannerState?.bestFormationCriteria ?? this.bestFormationCriteria,
      fixedFormationCode: plannerState?.fixedFormationCode ?? this.fixedFormationCode,
      matchDetail: plannerState?.matchDetail ?? this.matchDetail
    };
  }

  private buildTeamTrainingRequestFromPlanner(planner: ProjectTrainingPlanner): TeamTrainingRequest | null {
    const iniWeek = this.getPlannerIniWeek(planner);
    if (!iniWeek) {
      return null;
    }
    return this.buildTeamTrainingRequest(planner.autoRefreshBestFormation ?? false, {
      iniWeek,
      trainingPlans: planner.trainingPlans ?? [],
      customPlayers: planner.customPlayers ?? [],
      trainingPlanPercents: planner.trainingPlanPercents ?? {},
      bestFormationCriteria: planner.bestFormationCriteria ?? 'HATSTATS',
      fixedFormationCode: planner.fixedFormationCode ?? null,
      matchDetail: planner.matchDetail ?? this.createDefaultMatchDetail()
    });
  }

  private buildTeamTrainingRequestKey(request: TeamTrainingRequest): string {
    return JSON.stringify(request);
  }

  private restorePersistedTeamTraining(planner: ProjectTrainingPlanner): boolean {
    const persistedResponse = planner.teamTrainingResponse;
    if (!persistedResponse) {
      return false;
    }
    const currentRequest = this.buildTeamTrainingRequest(this.autoRefreshBestFormation);
    if (!currentRequest) {
      return false;
    }
    if (this.plannerRequestTimer !== null) {
      clearTimeout(this.plannerRequestTimer);
      this.plannerRequestTimer = null;
    }
    this.scheduledCalculateBestFormation = false;
    this.inFlightTeamTrainingRequestKey = null;
    this.lastSuccessfulTeamTrainingRequestKey = this.buildTeamTrainingRequestKey(currentRequest);
    this.syncPlannerPlayerWindows(currentRequest.players ?? []);
    this.applyTeamTrainingResponse(JSON.parse(JSON.stringify(persistedResponse)) as TeamTrainingResponse, currentRequest.iniWeek);
    this.stopTeamTrainingProgressPolling(true);
    this.isTeamTrainingLoading = false;
    this.hasRestoredPersistedTeamTraining = true;
    this.onBestFormationTimelineLeave();
    return true;
  }

  private getCurrentWeekInfo(): WeekInfo {
    return this.playService.getCurrentWeekInfo() ?? {
      season: 0,
      week: 0,
      date: this.plannerFallbackDate
    };
  }

  private getPlannerIniWeek(planner: ProjectTrainingPlanner): WeekInfo | null {
    if (planner.iniSeason == null || planner.iniWeek == null) {
      return null;
    }
    const matchingWeek = this.selectedTeam?.weeklyData?.find(weekData =>
      weekData.season === planner.iniSeason && weekData.week === planner.iniWeek
    );
    return matchingWeek
      ? {
          season: matchingWeek.season,
          week: matchingWeek.week,
          date: matchingWeek.date
        }
      : null;
  }

  private applyTeamTrainingResponse(response: TeamTrainingResponse, iniWeek: WeekInfo): void {
    this.teamTrainingResponse = response;
    this.plannerResultByPlayerId = this.buildPlannerResultMap(response, iniWeek);
    this.buildPlannerCaches(response);
    this.endWeekInfo = response.endWeek ?? null;
  }

  private startTeamTrainingProgressPolling(request: TeamTrainingRequest): void {
    this.stopTeamTrainingProgressPolling(false);
    this.updateTeamTrainingProgressFromRequest(request);
    this.teamTrainingProgressTimer = window.setInterval(() => {
      if (!this.isTeamTrainingLoading) {
        this.stopTeamTrainingProgressPolling(false);
        return;
      }
      if (this.teamTrainingProgressSub) {
        return;
      }
      this.teamTrainingProgressSub = this.dataService.teamTrainingProgress(request).subscribe({
        next: progress => {
          this.applyTeamTrainingProgress(progress);
        },
        error: () => {
          this.teamTrainingProgressSub = null;
        },
        complete: () => {
          this.teamTrainingProgressSub = null;
        }
      });
    }, 350);
  }

  private stopTeamTrainingProgressPolling(resetProgress: boolean): void {
    if (this.teamTrainingProgressTimer !== null) {
      clearInterval(this.teamTrainingProgressTimer);
      this.teamTrainingProgressTimer = null;
    }
    this.teamTrainingProgressSub?.unsubscribe();
    this.teamTrainingProgressSub = null;
    if (resetProgress) {
      this.teamTrainingProgressTotalWeeks = 0;
      this.teamTrainingProgressCalculatedWeeks = 0;
      this.teamTrainingProgressPercent = 0;
      return;
    }
    this.teamTrainingProgressCalculatedWeeks = this.teamTrainingProgressTotalWeeks;
    this.teamTrainingProgressPercent = this.teamTrainingProgressTotalWeeks > 0 ? 100 : 0;
  }

  private updateTeamTrainingProgressFromRequest(request: TeamTrainingRequest): void {
    const totalWeeks = (request.stages ?? []).reduce((sum, stage) => sum + (stage.duration ?? 0), 0);
    this.teamTrainingProgressTotalWeeks = Math.max(0, totalWeeks);
    this.teamTrainingProgressCalculatedWeeks = 0;
    this.teamTrainingProgressPercent = 0;
  }

  private applyTeamTrainingProgress(progress: TeamTrainingProgressResponse): void {
    this.teamTrainingProgressTotalWeeks = Math.max(0, progress.totalWeeks ?? 0);
    this.teamTrainingProgressCalculatedWeeks = Math.max(0, Math.min(progress.calculatedWeeks ?? 0, this.teamTrainingProgressTotalWeeks));
    const rawPercent = Number.isFinite(progress.percent) ? progress.percent : 0;
    this.teamTrainingProgressPercent = Math.max(0, Math.min(100, Math.round(rawPercent)));
  }

  private buildPlannerResultMap(response: TeamTrainingResponse, iniWeek: WeekInfo): Record<number, PlayerInfo> {
    const weekKeys = Object.keys(response.weekPlayers || {});
    if (weekKeys.length === 0) {
      this.latestResponseWeek = null;
      return {};
    }
    const latestWeek = Math.max(...weekKeys.map(key => Number(key)).filter(Number.isFinite));
    this.latestResponseWeek = Number.isFinite(latestWeek) ? latestWeek : null;
    const weekPlayers = response.weekPlayers[latestWeek] ?? [];
    const map: Record<number, PlayerInfo> = {};
    for (const player of weekPlayers) {
      map[player.id] = player;
    }
    for (const player of this.customPlayers) {
      const inclusionWeek = this.plannerPlayerWindowsByPlayerId[player.id]?.inclusionWeek ?? 1;
      if (map[player.id] || inclusionWeek <= latestWeek) {
        continue;
      }
      const elapsedDays = this.getDaysSinceAgeReference(player, iniWeek) + latestWeek * 7;
      const ageInDays = player.age * HATTRICK_DAYS_PER_YEAR + player.ageDays + elapsedDays;
      const result = {
        ...player,
        age: Math.floor(ageInDays / HATTRICK_DAYS_PER_YEAR),
        ageDays: ageInDays % HATTRICK_DAYS_PER_YEAR
      };
      const htms = calculateSubskillHtms(result, {});
      map[player.id] = {
        ...result,
        ...htms,
        playerSubSkill: result.playerSubSkill && {
          ...result.playerSubSkill,
          ...calculateSubskillHtms(result, result.playerSubSkill)
        }
      };
    }
    return map;
  }

  private buildPlannerCaches(response: TeamTrainingResponse): void {
    this.resetPlannerCaches();
    const weekPlayers = response.weekPlayers ?? {};
    const weekKeys = Object.keys(weekPlayers).map(key => Number(key)).filter(Number.isFinite);
    if (weekKeys.length === 0) {
      return;
    }
    const weekCount = Math.max(...weekKeys);
    for (const week of weekKeys) {
      const players = weekPlayers[week] ?? [];
      const map: Record<number, PlayerInfo> = {};
      for (const player of players) {
        map[player.id] = player;
      }
      this.plannerPlayersByWeek[week] = map;
    }

    if (weekCount <= 0) {
      return;
    }

    for (const player of this.players) {
      const htmsByWeek: Array<number | null> = [];
      let maxHtms: number | null = null;
      for (let week = 1; week <= weekCount; week++) {
        const weekMap = this.plannerPlayersByWeek[week];
        const weekPlayer = weekMap ? weekMap[player.id] : undefined;
        const htms = weekPlayer?.playerSubSkill?.htms ?? weekPlayer?.htms ?? null;
        htmsByWeek.push(htms);
        if (htms != null) {
          maxHtms = maxHtms == null ? htms : Math.max(maxHtms, htms);
        }
      }
      this.plannerHtmsByPlayerId[player.id] = htmsByWeek;
      this.plannerMaxHtmsByPlayerId[player.id] = maxHtms;

      if (maxHtms == null || !Number.isFinite(maxHtms)) {
        this.plannerMaxHtmsRangesByPlayerId[player.id] = [];
        continue;
      }

      const ranges: Array<{start: number; end: number}> = [];
      let currentStart: number | null = null;
      for (let i = 0; i < htmsByWeek.length; i++) {
        const week = i + 1;
        const value = htmsByWeek[i];
        if (value === maxHtms) {
          if (currentStart == null) {
            currentStart = week;
          }
        } else if (currentStart != null) {
          ranges.push({start: currentStart, end: week - 1});
          currentStart = null;
        }
      }
      if (currentStart != null) {
        ranges.push({start: currentStart, end: weekCount});
      }
      const percentPerWeek = 100 / weekCount;
      this.plannerMaxHtmsRangesByPlayerId[player.id] = ranges.map(range => {
        const leftPercent = (range.start - 1) * percentPerWeek;
        const widthPercent = (range.end - range.start + 1) * percentPerWeek;
        return {leftPercent, widthPercent};
      });
    }
  }

  private resetPlannerCaches(): void {
    this.plannerPlayersByWeek = {};
    this.plannerHtmsByPlayerId = {};
    this.plannerMaxHtmsByPlayerId = {};
    this.plannerMaxHtmsRangesByPlayerId = {};
  }

  getPlannerResultPlayer(playerId: number): PlayerInfo | null {
    return this.plannerResultByPlayerId[playerId] ?? null;
  }

  getPlannerWeekCount(): number {
    if (this.latestResponseWeek && this.latestResponseWeek > 0) {
      return Math.max(1, this.latestResponseWeek);
    }
    if (this.totalTrainingWeeks > 0) {
      return this.totalTrainingWeeks;
    }
    return 0;
  }

  onTimelineMove(event: MouseEvent, playerId: number): void {
    const weekCount = this.getPlannerWeekCount();
    if (weekCount <= 0) {
      return;
    }
    const target = event.currentTarget as HTMLElement | null;
    if (!target) {
      return;
    }
    const rect = target.getBoundingClientRect();
    const rawX = event.clientX - rect.left;
    const x = Math.max(0, Math.min(rect.width, rawX));
    const percent = rect.width > 0 ? x / rect.width : 0;
    const week = Math.max(1, Math.min(weekCount, Math.floor(percent * weekCount) + 1));
    this.hoverWeekByPlayerId[playerId] = week;
    const container = target.closest('.planner-center-body') as HTMLElement | null;
    const containerRect = container?.getBoundingClientRect();
    if (containerRect && containerRect.width > 0) {
      const popupHalf = this.timelinePopupWidth / 2;
      const minPercent = (popupHalf / containerRect.width) * 100;
      const maxPercent = 100 - minPercent;
      const rawPercent = ((event.clientX - containerRect.left) / containerRect.width) * 100;
      const clampedPercent = Math.max(minPercent, Math.min(maxPercent, rawPercent));
      this.hoverTimelinePercentByPlayerId[playerId] = clampedPercent;
    } else {
      this.hoverTimelinePercentByPlayerId[playerId] = percent * 100;
    }
  }

  onTimelineLeave(playerId: number): void {
    delete this.hoverWeekByPlayerId[playerId];
    delete this.hoverTimelinePercentByPlayerId[playerId];
  }

  onViewerPlayerTimelineMove(event: MouseEvent, playerId: number): void {
    if (this.viewerTotalWeeks <= 0) {
      return;
    }
    const week = this.getViewerWeekFromTimelineEvent(event);
    if (week != null) {
      this.viewerSelectedWeekByPlayerId[playerId] = week;
    }
  }

  onViewerPlayerTimelineLeave(playerId: number): void {
    const currentWeek = this.viewerSelectedWeekByPlayerId[playerId];
    if (currentWeek != null) {
      this.viewerSelectedWeekByPlayerId[playerId] = currentWeek;
    }
  }

  onBestFormationTimelineMove(event: MouseEvent): void {
    const weekCount = this.getPlannerWeekCount();
    if (weekCount <= 0) {
      this.onBestFormationTimelineLeave();
      return;
    }
    const target = event.currentTarget as HTMLElement | null;
    if (!target) {
      return;
    }
    const rect = target.getBoundingClientRect();
    const rawX = event.clientX - rect.left;
    const x = Math.max(0, Math.min(rect.width, rawX));
    const percent = rect.width > 0 ? x / rect.width : 0;
    this.bestFormationTimelineHoverWeek = Math.max(1, Math.min(weekCount, Math.floor(percent * weekCount) + 1));
    this.bestFormationTimelineHoverPercent = percent * 100;
  }

  onBestFormationTimelineLeave(): void {
    this.bestFormationTimelineHoverWeek = null;
    this.bestFormationTimelineHoverPercent = null;
  }

  getTimelineWeek(playerId: number): number | null {
    return this.hoverWeekByPlayerId[playerId] ?? null;
  }

  getTimelinePercent(playerId: number): number {
    const percent = this.hoverTimelinePercentByPlayerId[playerId];
    if (percent === undefined) {
      return 0;
    }
    return percent;
  }

  isPrimeWeek(playerId: number): boolean {
    const week = this.hoverWeekByPlayerId[playerId];
    const weekCount = this.getPlannerWeekCount();
    if (!week || weekCount <= 0) {
      return false;
    }
    return this.isMaxHtmsWeek(playerId, week, weekCount);
  }

  getTimelinePopupPlayer(playerId: number): PlayerInfo | null {
    const week = this.hoverWeekByPlayerId[playerId];
    if (!week || !this.teamTrainingResponse?.weekPlayers) {
      return null;
    }
    if (this.latestResponseWeek && week > this.latestResponseWeek) {
      return null;
    }
    const playersById = this.plannerPlayersByWeek[week];
    const popupPlayer = playersById ? playersById[playerId] ?? null : null;
    if (popupPlayer) {
      return popupPlayer;
    }
    const playerWindow = this.plannerPlayerWindowsByPlayerId[playerId];
    const firstObservedWeek = this.getPlannerFirstObservedWeek(playerId);
    if (
      playerWindow
      && week >= playerWindow.inclusionWeek
      && (playerWindow.departureWeek == null || week <= playerWindow.departureWeek)
      && (firstObservedWeek == null || week < firstObservedWeek)
    ) {
      return this.players.find(player => player.id === playerId) ?? null;
    }
    return null;
  }

  private getPlannerFirstObservedWeek(playerId: number): number | null {
    const weekCount = this.getPlannerWeekCount();
    for (let week = 1; week <= weekCount; week++) {
      if (this.plannerPlayersByWeek[week]?.[playerId]) {
        return week;
      }
    }
    return null;
  }

  getMaxHtmsRanges(playerId: number): Array<{leftPercent: number; widthPercent: number}> {
    return this.plannerMaxHtmsRangesByPlayerId[playerId] ?? [];
  }

  private isMaxHtmsWeek(playerId: number, week: number, weekCount: number): boolean {
    if (!this.teamTrainingResponse?.weekPlayers || week <= 0 || weekCount <= 0) {
      return false;
    }
    const maxHtms = this.plannerMaxHtmsByPlayerId[playerId];
    if (maxHtms == null) {
      return false;
    }
    const htms = this.plannerHtmsByPlayerId[playerId]?.[week - 1] ?? null;
    return htms != null && htms === maxHtms;
  }

  trackByPlayerId(_index: number, player: PlayerInfo): number {
    return player.id;
  }

  trackByViewerPlayerRow(_index: number, row: ViewerPlayerRow): number {
    return row.initialPlayer.id;
  }

  trackByStageIndex(index: number): number {
    return index;
  }

  getTrainingTypeIdForWeek(week: number): number | null {
    return this.getTrainingStageForWeek(week, this.trainingPlans)?.typeId ?? null;
  }

  private getDefaultCoach(): number {
    return this.staff?.trainer?.skillLevel ?? 0;
  }

  private getDefaultAssistants(): number {
    return this.staff?.staffMembers
      ?.filter(member => member.type === 1)
      ?.reduce((sum, member) => sum + (member.level ?? 0), 0) ?? 0;
  }

  getDurationLabel(weeks: number): string {
    if (weeks % 16 === 0) {
      const seasons = weeks / 16;
      const seasonKey = seasons === 1 ? 'ehm.season' : 'ehm.seasons';
      return `${weeks} (${seasons} ${this.translateService.instant(seasonKey)})`;
    }
    return `${weeks}`;
  }

  getTrainerLevelTranslationKey(level: number): string {
    return `ht.skill-level-${level + 3}`;
  }

  getTimelineColor(playerId: number): string {
    const week = this.hoverWeekByPlayerId[playerId];
    if (!week) {
      return 'rgba(0, 0, 0, 0.08)';
    }
    const typeId = this.getTrainingTypeIdForWeek(week);
    return trainingTypeColor(typeId ?? undefined);
  }

  private refreshPlayers(): void {
    if (this.viewMode !== 'training-planner' || this.trainingPlans.length === 0) {
      this.plannerPlayerWindowsByPlayerId = {};
      this.players = [...this.basePlayers];
      if (this.viewMode === 'training-planner') {
        this.players = this.playService.sortPlayers([...this.basePlayers, ...this.customPlayers]);
      }
      return;
    }
    const plannerPlayers = this.getPlannerTrainingPlayers();
    this.syncPlannerPlayerWindows(plannerPlayers);
    this.players = this.playService.sortPlayers(plannerPlayers.map(teamTrainingPlayer => teamTrainingPlayer.player));
  }

  private getPlannerTrainingPlayers(
    currentWeek: WeekInfo | null = this.playService.getCurrentWeekInfo(),
    trainingPlans: ProjectTrainingStage[] = this.trainingPlans,
    customPlayers: PlayerInfo[] = this.customPlayers
  ): TeamTrainingPlayer[] {
    const customTrainingPlayers = customPlayers.map(player => ({
      player,
      inclusionWeek: this.getCustomPlayerInclusionWeek(player, currentWeek)
    }));
    const team = this.selectedTeam;
    if (!team || !currentWeek) {
      return [...this.basePlayers.map(player => ({
        player,
        inclusionWeek: 1
      })), ...customTrainingPlayers];
    }

    const weeklyData = team.weeklyData ?? [];
    const startIndex = weeklyData.findIndex(weekData =>
      weekData.season === currentWeek.season && weekData.week === currentWeek.week
    );
    if (startIndex < 0) {
      return [...this.basePlayers.map(player => ({
        player,
        inclusionWeek: 1
      })), ...customTrainingPlayers];
    }

    const totalWeeks = Math.max(1, this.getTrainingPlanWeekCount(trainingPlans));
    const endIndex = Math.min(weeklyData.length - 1, startIndex + totalWeeks);
    const maxObservedIndex = weeklyData.length - 1;
    const filter = this.selectedProject?.planner?.filter;
    const filterIds = new Set(filter?.playerIds ?? []);
    const isPlayerAllowed = (player: PlayerInfo): boolean => {
      if (!filter) {
        return true;
      }
      if (filter.mode === 'inclusive') {
        return filterIds.has(player.id);
      }
      if (filter.mode === 'exclusive') {
        return !filterIds.has(player.id);
      }
      return true;
    };

    const playersById = new Map<number, TeamTrainingPlayer>();
    const lastSeenIndexByPlayerId = new Map<number, number>();
    for (let index = startIndex; index <= endIndex; index++) {
      const weekData = weeklyData[index];
      const offset = index - startIndex;
      const inclusionWeek = Math.max(1, offset);
      for (const player of weekData.players ?? []) {
        if (!isPlayerAllowed(player)) {
          continue;
        }
        lastSeenIndexByPlayerId.set(player.id, index);
        if (!playersById.has(player.id)) {
          playersById.set(player.id, {
            player,
            inclusionWeek
          });
        }
      }
    }

    const teamTrainingPlayers = Array.from(playersById.values())
      .map(teamTrainingPlayer => {
        const lastSeenIndex = lastSeenIndexByPlayerId.get(teamTrainingPlayer.player.id) ?? startIndex;
        const departureWeek = lastSeenIndex < maxObservedIndex
          ? Math.max(0, lastSeenIndex - startIndex)
          : null;
        return {
          ...teamTrainingPlayer,
          departureWeek
        };
      })
      .filter(teamTrainingPlayer => teamTrainingPlayer.departureWeek == null || teamTrainingPlayer.departureWeek >= 1);

    const sortedPlayers = this.playService.sortPlayers(teamTrainingPlayers.map(teamTrainingPlayer => teamTrainingPlayer.player));
    const teamTrainingPlayerById = new Map(teamTrainingPlayers.map(teamTrainingPlayer => [teamTrainingPlayer.player.id, teamTrainingPlayer]));
    return sortedPlayers.reduce<TeamTrainingPlayer[]>((acc, player) => {
      const teamTrainingPlayer = teamTrainingPlayerById.get(player.id);
      if (teamTrainingPlayer) {
        acc.push(teamTrainingPlayer);
      }
      return acc;
    }, []).concat(customTrainingPlayers);
  }

  private getCustomPlayerInclusionWeek(player: PlayerInfo, planStart: WeekInfo | null): number {
    const currentAge = player.age * HATTRICK_DAYS_PER_YEAR + (player.ageDays ?? 0);
    const inclusionAge = player.inclusionAge == null
      ? Math.max(17 * HATTRICK_DAYS_PER_YEAR, currentAge)
      : player.inclusionAge * HATTRICK_DAYS_PER_YEAR + (player.inclusionAgeDays ?? 0);
    const elapsedDays = this.getDaysSinceAgeReference(player, planStart);
    return Math.max(1, Math.ceil((inclusionAge - currentAge - elapsedDays) / 7) || 1);
  }

  private getDaysSinceAgeReference(player: PlayerInfo, planStart: WeekInfo | null): number {
    const reference = player.ageReference;
    if (!reference || !planStart) {
      return 0;
    }
    return ((planStart.season - reference.season) * 16 + planStart.week - reference.week) * 7;
  }

  private syncPlannerPlayerWindows(players: TeamTrainingPlayer[]): void {
    this.plannerPlayerWindowsByPlayerId = players.reduce<Record<number, {inclusionWeek: number; departureWeek: number | null}>>((acc, player) => {
      acc[player.player.id] = {
        inclusionWeek: player.inclusionWeek,
        departureWeek: player.departureWeek ?? null
      };
      return acc;
    }, {});
  }

  getPlannerLeadingMask(playerId: number): {widthPercent: number} | null {
    const window = this.plannerPlayerWindowsByPlayerId[playerId];
    const totalWeeks = this.getPlannerWeekCount() || this.totalTrainingWeeks;
    if (!window || totalWeeks <= 0 || window.inclusionWeek <= 1) {
      return null;
    }
    return {
      widthPercent: Math.min(100, ((window.inclusionWeek - 1) / totalWeeks) * 100)
    };
  }

  getPlannerTrailingMask(playerId: number): {leftPercent: number; widthPercent: number} | null {
    const window = this.plannerPlayerWindowsByPlayerId[playerId];
    const totalWeeks = this.getPlannerWeekCount() || this.totalTrainingWeeks;
    if (!window || totalWeeks <= 0 || window.departureWeek == null || window.departureWeek >= totalWeeks) {
      return null;
    }
    return {
      leftPercent: (window.departureWeek / totalWeeks) * 100,
      widthPercent: ((totalWeeks - window.departureWeek) / totalWeeks) * 100
    };
  }

  isPlannerPlayerDeparted(playerId: number): boolean {
    const window = this.plannerPlayerWindowsByPlayerId[playerId];
    const totalWeeks = this.getPlannerWeekCount() || this.totalTrainingWeeks;
    if (!window || totalWeeks <= 0 || window.departureWeek == null) {
      return false;
    }
    return window.departureWeek < totalWeeks;
  }

  private getDefaultParticipationValues(
    playerIndex: number,
    trainingPlans: ProjectTrainingStage[] = this.trainingPlans
  ): number[] {
    return trainingPlans.map(plan => this.getDefaultParticipationValue(plan.typeId, playerIndex));
  }

  private getTrainingPlanWeekCount(trainingPlans: ProjectTrainingStage[]): number {
    return trainingPlans.reduce((sum, plan) => sum + (plan.weeks || 0), 0);
  }

  private getStageWeekRange(index: number): {startWeek: number; endWeek: number} | null {
    if (index < 0 || index >= this.trainingPlans.length) {
      return null;
    }
    let startWeek = 1;
    for (let i = 0; i < index; i++) {
      startWeek += this.trainingPlans[i]?.weeks ?? 0;
    }
    const duration = this.trainingPlans[index]?.weeks ?? 0;
    return {
      startWeek,
      endWeek: startWeek + Math.max(0, duration) - 1
    };
  }

  private rebuildViewerState(): void {
    this.viewerFollowUpSub?.unsubscribe();
    this.viewerFollowUpSub = null;
    this.viewerStageComparisons = [];
    this.viewerPlayerRows = [];
    this.viewerPlannedPlayersByWeek = {};
    this.viewerRealPlayersByWeek = {};
    this.viewerProjectedPlayersByWeek = {};
    this.viewerPlannedSegments = [];
    this.viewerSelectedWeekByPlayerId = {};
    this.viewerCompletedWeeks = 0;
    this.viewerTotalWeeks = 0;
    this.viewerMismatchWeeks = 0;
    this.viewerFollowUpResponse = null;
    this.isViewerLoading = false;
    this.viewerSelectedWeek = null;

    if (this.viewMode !== 'training-plan-viewer') {
      return;
    }

    const project = this.selectedProject;
    const planner = project?.planner;
    const trainingPlans = planner?.trainingPlans ?? [];
    this.viewerHasSavedPlanner = !!trainingPlans.length;
    if (!planner || !this.selectedTeam || !this.dataResponse || trainingPlans.length === 0) {
      return;
    }
    const followUpState = this.getViewerFollowUpState(planner);
    if (!followUpState) {
      return;
    }
    this.isViewerLoading = true;
    const requestToken = ++this.viewerFollowUpRequestToken;
    this.viewerFollowUpSub = this.dataService.teamTrainingFollowUp({
      teamId: this.selectedTeam.team.id,
      dataResponse: this.buildViewerDataResponsePayload(),
      teamTrainingRequest: followUpState.request,
      teamTrainingResponse: followUpState.response
    }).subscribe({
      next: response => {
        if (requestToken !== this.viewerFollowUpRequestToken) {
          return;
        }
        this.isViewerLoading = false;
        this.applyViewerFollowUpResponse(response, followUpState.request);
      },
      error: error => {
        if (requestToken !== this.viewerFollowUpRequestToken) {
          return;
        }
        this.isViewerLoading = false;
        console.error('teamTraining follow-up request failed', error);
      }
    });
  }

  private getViewerFollowUpState(planner: ProjectTrainingPlanner): {request: TeamTrainingRequest; response: TeamTrainingResponse} | null {
    const currentRequest = this.buildTeamTrainingRequestFromPlanner(planner);
    if (currentRequest && this.teamTrainingResponse) {
      const currentRequestKey = this.buildTeamTrainingRequestKey(currentRequest);
      if (currentRequestKey === this.lastSuccessfulTeamTrainingRequestKey) {
        return {
          request: currentRequest,
          response: this.teamTrainingResponse
        };
      }
    }
    if (currentRequest && planner.teamTrainingResponse) {
      return {
        request: currentRequest,
        response: planner.teamTrainingResponse
      };
    }
    return null;
  }

  private applyViewerFollowUpResponse(response: TeamTrainingFollowUpResponse, request: TeamTrainingRequest): void {
    this.viewerFollowUpResponse = response;
    this.viewerTotalWeeks = Math.max(...Object.keys(response.weekTrainingPlanned ?? {}).map(Number).filter(Number.isFinite), 0);
    this.viewerCompletedWeeks = Math.max(...Object.keys(response.weekTraining ?? {}).map(Number).filter(Number.isFinite), 0);

    this.viewerPlannedPlayersByWeek = this.mapViewerPlayersByWeek(response.weekPlayersPlanned);
    this.viewerRealPlayersByWeek = this.mapViewerPlayersByWeek(response.weekPlayers);
    this.viewerProjectedPlayersByWeek = this.mapViewerPlayersByWeek(response.weekPlayersPlannedFromActual);
    this.viewerPlannedSegments = this.buildViewerPlannedSegments(response);

    this.viewerStageComparisons = [];
    for (let offsetWeek = 1; offsetWeek <= this.viewerTotalWeeks; offsetWeek++) {
      const plannedWeekTraining = response.weekTrainingPlanned?.[offsetWeek];
      const actualWeekTraining = response.weekTraining?.[offsetWeek];
      const actualWeekInfo = response.weekInfo?.[offsetWeek];
      const expectedTypeId = plannedWeekTraining?.training?.trainingType ?? null;
      const expectedCoach = plannedWeekTraining?.staff?.trainer?.skillLevel ?? null;
      const expectedAssistants = this.getViewerSelectedAssistantsLevel(plannedWeekTraining ?? null);
      const expectedIntensity = plannedWeekTraining?.training?.trainingLevel ?? null;
      const expectedStamina = plannedWeekTraining?.training?.staminaTrainingPart ?? null;
      const actualTypeId = actualWeekTraining?.training?.trainingType ?? null;
      const actualCoach = actualWeekTraining?.staff?.trainer?.skillLevel ?? null;
      const actualAssistants = this.getViewerSelectedAssistantsLevel(actualWeekTraining ?? null);
      const actualIntensity = actualWeekTraining?.training?.trainingLevel ?? null;
      const actualStamina = actualWeekTraining?.training?.staminaTrainingPart ?? null;
      const matches = actualTypeId != null
        && expectedTypeId != null
        && actualTypeId === expectedTypeId
        && actualCoach === expectedCoach
        && actualAssistants === expectedAssistants
        && actualIntensity === expectedIntensity
        && actualStamina === expectedStamina;
      this.viewerStageComparisons.push({
        offsetWeek,
        season: actualWeekInfo?.season ?? null,
        week: actualWeekInfo?.week ?? null,
        date: actualWeekInfo?.date ?? null,
        expectedTypeId,
        expectedCoach,
        expectedAssistants,
        expectedIntensity,
        expectedStamina,
        actualTypeId,
        actualCoach,
        actualAssistants,
        actualIntensity,
        actualStamina,
        matches
      });
    }

    this.viewerMismatchWeeks = this.viewerStageComparisons.filter(comparison =>
      comparison.actualTypeId != null && !comparison.matches
    ).length;

    const initialPlayers = this.playService.sortPlayers(response.initialPlayers ?? []);
    const initialPlayerIds = initialPlayers.map(player => player.id);
    this.viewerRequestedPlayerWindowsByPlayerId = this.indexViewerRequestedPlayerWindows(request?.players ?? [], initialPlayerIds);
    this.viewerPlannedPlayerWindowsByPlayerId = this.buildViewerPlayerWindows(this.viewerPlannedPlayersByWeek, initialPlayerIds);
    this.viewerRealPlayerWindowsByPlayerId = this.buildViewerPlayerWindows(
      this.mergeViewerPlayersByWeek(this.viewerRealPlayersByWeek, this.viewerProjectedPlayersByWeek),
      initialPlayerIds
    );
    // Fictitious players have no recorded training history. Their availability comes from the saved plan.
    for (const playerId of initialPlayerIds.filter(id => id < 0)) {
      const plannedWindow = this.viewerPlannedPlayerWindowsByPlayerId[playerId]
        ?? this.viewerRequestedPlayerWindowsByPlayerId[playerId];
      if (plannedWindow) {
        this.viewerRealPlayerWindowsByPlayerId[playerId] = plannedWindow;
      }
    }
    this.viewerPlayerRows = initialPlayers.map(initialPlayer => {
      const initialHtms = this.getPlayerHtmsValue(initialPlayer);
      const plannedSeries: Array<number | null> = [];
      const realSeries: Array<number | null> = [];
      const realPercents: Array<number | null> = [];
      let maxHtms = initialHtms ?? 0;

      for (let offsetWeek = 1; offsetWeek <= this.viewerTotalWeeks; offsetWeek++) {
        const plannedPlayer = this.viewerPlannedPlayersByWeek[offsetWeek]?.[initialPlayer.id] ?? null;
        const plannedHtms = this.getPlayerHtmsValue(plannedPlayer);
        plannedSeries.push(plannedHtms);
        if (plannedHtms != null) {
          maxHtms = Math.max(maxHtms, plannedHtms);
        }

        const realPlayer = this.viewerRealPlayersByWeek[offsetWeek]?.[initialPlayer.id] ?? null;
        const projectedPlayer = this.viewerProjectedPlayersByWeek[offsetWeek]?.[initialPlayer.id] ?? null;
        const actualTypeId = response.weekTraining?.[offsetWeek]?.training?.trainingType ?? null;
        const expectedTypeId = response.weekTrainingPlanned?.[offsetWeek]?.training?.trainingType ?? null;
        const effectiveRealPlayer = realPlayer ?? projectedPlayer;
        const effectiveTypeId = actualTypeId ?? expectedTypeId;
        const realHtms = this.getPlayerHtmsValue(effectiveRealPlayer);
        realSeries.push(realHtms);
        realPercents.push(effectiveRealPlayer ? this.getViewerActualTrainingPercent(effectiveRealPlayer, effectiveTypeId) : null);
        if (realHtms != null) {
          maxHtms = Math.max(maxHtms, realHtms);
        }

        const projectedHtms = this.getPlayerHtmsValue(this.viewerProjectedPlayersByWeek[offsetWeek]?.[initialPlayer.id] ?? null);
        if (projectedHtms != null) {
          maxHtms = Math.max(maxHtms, projectedHtms);
        }
      }

      const plannedPercents = this.viewerPlannedSegments.map(segment =>
        response.weekParticipationExpected?.[segment.startWeek]?.[initialPlayer.id] ?? response.weekParticipationPlanned?.[segment.startWeek]?.[initialPlayer.id] ?? 100
      );

      return {
        initialPlayer,
        plannedPercents,
        realPercents,
        plannedSeries,
        realSeries,
        maxHtms: maxHtms > 0 ? maxHtms : 1
      };
    });

    const defaultWeek = this.getViewerDefaultSelectedWeek();
    this.viewerSelectedWeek = defaultWeek > 0 ? defaultWeek : null;
    for (const row of this.viewerPlayerRows) {
      this.viewerSelectedWeekByPlayerId[row.initialPlayer.id] = defaultWeek;
    }
  }

  private mapViewerPlayersByWeek(weekPlayers: Record<number, PlayerInfo[]> | undefined): Record<number, Record<number, PlayerInfo>> {
    if (!weekPlayers) {
      return {};
    }
    return Object.keys(weekPlayers)
      .map(key => Number(key))
      .filter(Number.isFinite)
      .reduce<Record<number, Record<number, PlayerInfo>>>((acc, week) => {
        acc[week] = {};
        for (const player of weekPlayers[week] ?? []) {
          acc[week][player.id] = player;
        }
        return acc;
      }, {});
  }

  private buildViewerPlannedSegments(response: TeamTrainingFollowUpResponse): ViewerTrainingSegment[] {
    const weeks = Object.keys(response.weekTrainingPlanned ?? {}).map(Number).filter(Number.isFinite).sort((a, b) => a - b);
    const segments: ViewerTrainingSegment[] = [];
    for (const week of weeks) {
      const weekTraining = response.weekTrainingPlanned?.[week];
      const typeId = weekTraining?.training?.trainingType ?? null;
      const coach = weekTraining?.staff?.trainer?.skillLevel ?? null;
      const assistants = this.getViewerSelectedAssistantsLevel(weekTraining ?? null);
      const intensity = weekTraining?.training?.trainingLevel ?? null;
      const stamina = weekTraining?.training?.staminaTrainingPart ?? null;
      const lastSegment = segments[segments.length - 1];
      const canMerge = !!lastSegment
        && lastSegment.typeId === typeId
        && lastSegment.coach === coach
        && lastSegment.assistants === assistants
        && lastSegment.intensity === intensity
        && lastSegment.stamina === stamina
        && lastSegment.startWeek + lastSegment.weeks === week;
      if (canMerge) {
        lastSegment.weeks += 1;
        continue;
      }
      segments.push({
        startWeek: week,
        weeks: 1,
        typeId: typeId ?? 0,
        coach,
        assistants,
        intensity,
        stamina
      });
    }
    return segments;
  }

  private buildViewerPlayerWindows(
    playersByWeek: Record<number, Record<number, PlayerInfo>>,
    playerIds: number[]
  ): Record<number, ViewerPlayerWindow> {
    const windows: Record<number, ViewerPlayerWindow> = {};
    for (const playerId of playerIds) {
      let inclusionWeek: number | null = null;
      let departureWeek: number | null = null;
      for (let week = 1; week <= this.viewerTotalWeeks; week++) {
        if (playersByWeek[week]?.[playerId]) {
          inclusionWeek ??= week;
          departureWeek = week;
        }
      }
      if (inclusionWeek == null || departureWeek == null) {
        continue;
      }
      windows[playerId] = {
        inclusionWeek,
        departureWeek: departureWeek < this.viewerTotalWeeks ? departureWeek : null
      };
    }
    return windows;
  }

  private mergeViewerPlayersByWeek(
    primary: Record<number, Record<number, PlayerInfo>>,
    secondary: Record<number, Record<number, PlayerInfo>>
  ): Record<number, Record<number, PlayerInfo>> {
    const merged: Record<number, Record<number, PlayerInfo>> = {};
    for (let week = 1; week <= this.viewerTotalWeeks; week++) {
      merged[week] = {
        ...(secondary[week] ?? {}),
        ...(primary[week] ?? {})
      };
    }
    return merged;
  }

  private indexViewerRequestedPlayerWindows(
    players: TeamTrainingPlayer[],
    playerIds: number[]
  ): Record<number, ViewerPlayerWindow> {
    const allowedIds = new Set(playerIds);
    return (players ?? []).reduce<Record<number, ViewerPlayerWindow>>((acc, teamTrainingPlayer) => {
      const playerId = teamTrainingPlayer.player?.id;
      if (playerId == null || !allowedIds.has(playerId)) {
        return acc;
      }
      acc[playerId] = {
        inclusionWeek: Math.max(1, teamTrainingPlayer.inclusionWeek ?? 1),
        departureWeek: teamTrainingPlayer.departureWeek ?? null
      };
      return acc;
    }, {});
  }

  private buildViewerDataResponsePayload(): DataResponse {
    const payload = JSON.parse(JSON.stringify(this.dataResponse)) as DataResponse;
    const selectedTeamId = this.selectedTeam?.team.id ?? null;
    if (selectedTeamId != null) {
      payload.teams = (payload.teams ?? []).filter(team => team.team?.id === selectedTeamId);
    }
    payload.teams?.forEach(team => {
      team.weeklyData?.forEach(weekData => {
        weekData.players?.forEach(player => {
          delete player.changes;
        });
      });
    });
    return payload;
  }

  private getTrainingStageForWeek(week: number, plans: ProjectTrainingStage[]): ProjectTrainingStage | null {
    if (week <= 0 || plans.length === 0) {
      return null;
    }
    let accumulated = 0;
    for (const plan of plans) {
      accumulated += plan.weeks;
      if (week <= accumulated) {
        return plan;
      }
    }
    return plans[plans.length - 1] ?? null;
  }

  private getViewerActualTrainingPercent(player: PlayerInfo | null, typeId: number | null): number | null {
    if (!player?.playerTraining || typeId == null) {
      return null;
    }
    const keys = this.getPlayerTrainingKeysForType(typeId);
    if (keys.length === 0) {
      return null;
    }
    const values = keys
      .map(key => player.playerTraining?.[key] ?? 0)
      .filter(value => Number.isFinite(value));
    return values.length > 0 ? Math.max(...values) : null;
  }

  private getPlayerTrainingKeysForType(typeId: number): Array<keyof PlayerTrainingInfo> {
    switch (typeId) {
      case 2:
        return ['setPieces'];
      case 3:
      case 11:
        return ['defender'];
      case 4:
        return ['scorer'];
      case 5:
      case 12:
        return ['winger'];
      case 6:
        return ['scorer', 'setPieces'];
      case 7:
      case 10:
        return ['passing'];
      case 8:
        return ['playmaker'];
      case 9:
        return ['keeper'];
      default:
        return [];
    }
  }

  private getPlayerHtmsValue(player: PlayerInfo | null | undefined): number | null {
    return player?.playerSubSkill?.htms ?? player?.htms ?? null;
  }

  getViewerCompletedPercent(): number {
    if (this.viewerTotalWeeks <= 0) {
      return 0;
    }
    return Math.round((this.viewerCompletedWeeks / this.viewerTotalWeeks) * 100);
  }

  getViewerProgressText(): string {
    return `${this.viewerCompletedWeeks}/${this.viewerTotalWeeks} ${this.translateService.instant('ehm.weeks')}`;
  }

  getViewerTimelineGridColumns(): string {
    const totalWeeks = Math.max(1, this.viewerTotalWeeks);
    return `repeat(${totalWeeks}, minmax(0, 1fr))`;
  }

  getViewerSelectedWeek(): number | null {
    if (this.viewerSelectedWeek != null) {
      return this.viewerSelectedWeek;
    }
    const defaultWeek = this.getViewerDefaultSelectedWeek();
    return defaultWeek > 0 ? defaultWeek : null;
  }

  getViewerSelectedWeekLeftPercent(): number {
    const week = this.getViewerSelectedWeek();
    if (!week || this.viewerTotalWeeks <= 0) {
      return 0;
    }
    return ((week - 1) / this.viewerTotalWeeks) * 100;
  }

  getViewerSelectedWeekWidthPercent(): number {
    if (this.viewerTotalWeeks <= 0) {
      return 0;
    }
    return 100 / this.viewerTotalWeeks;
  }

  getViewerSelectedComparison(): ViewerStageComparison | null {
    const week = this.getViewerSelectedWeek();
    return week != null ? this.getViewerComparisonForWeek(week) : null;
  }

  getViewerSelectedPlannedStage(): ViewerTrainingSegment | null {
    const week = this.getViewerSelectedWeek();
    if (week == null) {
      return null;
    }
    const stageIndex = this.getViewerStageIndexForWeek(week);
    return stageIndex != null ? (this.viewerPlannedSegments[stageIndex] ?? null) : null;
  }

  getViewerSelectedRealWeekData() {
    const comparison = this.getViewerSelectedComparison();
    if (!comparison) {
      return null;
    }
    return this.viewerFollowUpResponse?.weekTraining?.[comparison.offsetWeek]
      ?? this.viewerFollowUpResponse?.weekTrainingPlanned?.[comparison.offsetWeek]
      ?? null;
  }

  getViewerSelectedPlannedWeekInfo(): {season: number; week: number; date: string | null} | null {
    const comparison = this.getViewerSelectedComparison();
    const weekInfo = comparison ? this.viewerFollowUpResponse?.weekInfoPlanned?.[comparison.offsetWeek] : null;
    if (!weekInfo) {
      return null;
    }
    return {season: weekInfo.season, week: weekInfo.week, date: weekInfo.date ?? null};
  }

  getViewerSelectedAssistantsLevel(weekData: {staff?: StaffInfo | null} | null): number {
    return weekData?.staff?.staffMembers
      ?.filter(member => member.type === 1)
      ?.reduce((sum, member) => sum + (member.level ?? 0), 0) ?? 0;
  }

  getViewerPlanStageGridColumn(segment: ViewerTrainingSegment): string {
    return `${segment.startWeek} / span ${Math.max(1, segment.weeks)}`;
  }

  getViewerPlannedStageState(playerId: number, segment: ViewerTrainingSegment): 'active' | 'inactive' | 'partial' {
    const window = this.viewerPlannedPlayerWindowsByPlayerId[playerId];
    const startWeek = segment.startWeek;
    const endWeek = segment.startWeek + Math.max(1, segment.weeks) - 1;
    if (!window) {
      return 'inactive';
    }
    if (endWeek < window.inclusionWeek) {
      return 'inactive';
    }
    if (window.departureWeek != null && startWeek > window.departureWeek) {
      return 'inactive';
    }
    if (
      (window.inclusionWeek > startWeek && window.inclusionWeek <= endWeek)
      || (window.departureWeek != null && window.departureWeek >= startWeek && window.departureWeek < endWeek)
    ) {
      return 'partial';
    }
    return 'active';
  }

  getViewerPlannedStageLeadingMask(playerId: number, segment: ViewerTrainingSegment): {widthPercent: number} | null {
    const window = this.viewerPlannedPlayerWindowsByPlayerId[playerId];
    const startWeek = segment.startWeek;
    const endWeek = segment.startWeek + Math.max(1, segment.weeks) - 1;
    if (!window) {
      return {widthPercent: 100};
    }
    if (window.inclusionWeek <= startWeek) {
      return null;
    }
    if (window.inclusionWeek > endWeek) {
      return {widthPercent: 100};
    }
    const stageWeeks = endWeek - startWeek + 1;
    return {
      widthPercent: ((window.inclusionWeek - startWeek) / stageWeeks) * 100
    };
  }

  getViewerPlannedStageTrailingMask(playerId: number, segment: ViewerTrainingSegment): {leftPercent: number; widthPercent: number} | null {
    const window = this.viewerPlannedPlayerWindowsByPlayerId[playerId];
    const startWeek = segment.startWeek;
    const endWeek = segment.startWeek + Math.max(1, segment.weeks) - 1;
    if (!window || window.departureWeek == null) {
      return null;
    }
    if (window.departureWeek >= endWeek) {
      return null;
    }
    if (window.departureWeek < startWeek) {
      return {leftPercent: 0, widthPercent: 100};
    }
    const stageWeeks = endWeek - startWeek + 1;
    return {
      leftPercent: ((window.departureWeek - startWeek + 1) / stageWeeks) * 100,
      widthPercent: ((endWeek - window.departureWeek) / stageWeeks) * 100
    };
  }

  isViewerRealWeekActive(playerId: number, week: number): boolean {
    const window = this.viewerRealPlayerWindowsByPlayerId[playerId];
    if (!window) {
      return false;
    }
    if (week < window.inclusionWeek) {
      return false;
    }
    return window.departureWeek == null || week <= window.departureWeek;
  }

  getViewerRealLeadingMask(playerId: number): {widthPercent: number} | null {
    const window = this.viewerRealPlayerWindowsByPlayerId[playerId];
    if (!window || this.viewerTotalWeeks <= 0 || window.inclusionWeek <= 1) {
      return null;
    }
    return {
      widthPercent: Math.min(100, ((window.inclusionWeek - 1) / this.viewerTotalWeeks) * 100)
    };
  }

  getViewerRealTrailingMask(playerId: number): {leftPercent: number; widthPercent: number} | null {
    const window = this.viewerRealPlayerWindowsByPlayerId[playerId];
    if (!window || this.viewerTotalWeeks <= 0 || window.departureWeek == null || window.departureWeek >= this.viewerTotalWeeks) {
      return null;
    }
    return {
      leftPercent: (window.departureWeek / this.viewerTotalWeeks) * 100,
      widthPercent: ((this.viewerTotalWeeks - window.departureWeek) / this.viewerTotalWeeks) * 100
    };
  }

  onViewerPlanTimelineMove(event: MouseEvent): void {
    const week = this.getViewerWeekFromTimelineEvent(event);
    if (week != null) {
      this.viewerSelectedWeek = week;
      this.syncViewerSelectedWeekToPlayers(week);
    }
  }

  onViewerRealWeekEnter(event: MouseEvent, comparison: ViewerStageComparison): void {
    this.viewerSelectedWeek = comparison.offsetWeek;
  }

  onViewerRealTimelineMove(event: MouseEvent): void {
    const week = this.getViewerWeekFromTimelineEvent(event);
    if (week != null) {
      this.viewerSelectedWeek = week;
    }
  }

  onViewerTimelineLeave(): void {
    if (this.viewerSelectedWeek == null) {
      const defaultWeek = this.getViewerDefaultSelectedWeek();
      this.viewerSelectedWeek = defaultWeek > 0 ? defaultWeek : null;
      if (this.viewerSelectedWeek != null) {
        this.syncViewerSelectedWeekToPlayers(this.viewerSelectedWeek);
      }
    }
  }

  private syncViewerSelectedWeekToPlayers(week: number): void {
    for (const row of this.viewerPlayerRows) {
      this.viewerSelectedWeekByPlayerId[row.initialPlayer.id] = week;
    }
  }

  private getViewerWeekFromTimelineEvent(event: MouseEvent): number | null {
    const target = event.currentTarget as HTMLElement | null;
    if (!target || this.viewerTotalWeeks <= 0) {
      return null;
    }
    const rect = target.getBoundingClientRect();
    if (rect.width <= 0) {
      return null;
    }
    const rawX = event.clientX - rect.left;
    const x = Math.max(0, Math.min(rect.width, rawX));
    const percent = x / rect.width;
    return Math.max(1, Math.min(this.viewerTotalWeeks, Math.floor(percent * this.viewerTotalWeeks) + 1));
  }

  isViewerHoverMismatch(): boolean {
    const comparison = this.getViewerSelectedComparison();
    return !!comparison && comparison.actualTypeId != null && !comparison.matches;
  }

  getViewerPlayerWeekIndicator(row: ViewerPlayerRow, comparison: ViewerStageComparison): string | null {
    return this.viewerFollowUpResponse?.weekPlayerIndicators?.[comparison.offsetWeek]?.[row.initialPlayer.id] ?? null;
  }

  isViewerPlayerWeekWarning(row: ViewerPlayerRow, comparison: ViewerStageComparison, index: number): boolean {
    return this.getViewerPlayerWeekIndicator(row, comparison) === 'warning';
  }

  isViewerPlayerWeekPositive(row: ViewerPlayerRow, comparison: ViewerStageComparison, index: number): boolean {
    return this.getViewerPlayerWeekIndicator(row, comparison) === 'positive';
  }

  getViewerRealWeekTooltip(row: ViewerPlayerRow, comparison: ViewerStageComparison, index: number): string {
    if (!this.isViewerRealWeekActive(row.initialPlayer.id, comparison.offsetWeek)) {
      return '';
    }

    const effectiveTypeId = this.getViewerDisplayedRealTypeId(comparison);
    if (effectiveTypeId == null) {
      return this.translateService.instant('ehm.pending');
    }

    const parts: string[] = [this.translateService.instant('ht.training-type-' + effectiveTypeId)];
    const percent = row.realPercents[index];
    if (percent != null) {
      parts.push(`${Math.round(percent)}%`);
    }
    return parts.join(' ');
  }

  getViewerDisplayedRealTypeId(comparison: ViewerStageComparison): number | null {
    return comparison.actualTypeId ?? null;
  }

  private getViewerComparisonForWeek(week: number): ViewerStageComparison | null {
    return this.viewerStageComparisons.find(comparison => comparison.offsetWeek === week) ?? null;
  }

  getViewerPlayerSelectedWeek(playerId: number): number | null {
    const selectedWeek = this.viewerSelectedWeekByPlayerId[playerId];
    if (selectedWeek != null) {
      return selectedWeek;
    }
    const defaultWeek = this.getViewerDefaultSelectedWeek();
    return defaultWeek > 0 ? defaultWeek : null;
  }

  getViewerPlayerSelectedWeekLeftPercent(playerId: number): number {
    const week = this.getViewerPlayerSelectedWeek(playerId);
    if (!week || this.viewerTotalWeeks <= 0) {
      return 0;
    }
    return ((week - 1) / this.viewerTotalWeeks) * 100;
  }

  getViewerPlayerSelectedWeekWidthPercent(): number {
    if (this.viewerTotalWeeks <= 0) {
      return 0;
    }
    return 100 / this.viewerTotalWeeks;
  }

  getViewerPlayerSelectedWeekInfo(playerId: number): {offsetWeek: number; season: number; week: number; date: string | null} | null {
    const offsetWeek = this.getViewerPlayerSelectedWeek(playerId);
    if (!offsetWeek) {
      return null;
    }
    const weekInfo = this.viewerFollowUpResponse?.weekInfoPlanned?.[offsetWeek];
    if (!weekInfo) {
      return null;
    }
    return {
      offsetWeek,
      season: weekInfo.season,
      week: weekInfo.week,
      date: weekInfo.date ?? null
    };
  }

  getViewerPlannedComparablePlayer(playerId: number): PlayerInfo | null {
    const week = this.getViewerPlayerSelectedWeek(playerId);
    if (!week) {
      return null;
    }
    if (!this.getViewerEstimatedComparablePlayer(playerId)) {
      return null;
    }
    const requestedWindow = this.viewerRequestedPlayerWindowsByPlayerId[playerId];
    if (playerId >= 0 && requestedWindow && requestedWindow.inclusionWeek > 1) {
      if (week <= requestedWindow.inclusionWeek) {
        return this.viewerPlayerRows.find(row => row.initialPlayer.id === playerId)?.initialPlayer ?? null;
      }
      return this.viewerPlannedPlayersByWeek[week - 1]?.[playerId]
        ?? this.viewerPlannedPlayersByWeek[week]?.[playerId]
        ?? null;
    }
    return this.viewerPlannedPlayersByWeek[week]?.[playerId] ?? null;
  }

  getViewerEstimatedComparablePlayer(playerId: number): PlayerInfo | null {
    const week = this.getViewerPlayerSelectedWeek(playerId);
    if (!week) {
      return null;
    }
    return this.viewerRealPlayersByWeek[week]?.[playerId]
      ?? this.viewerProjectedPlayersByWeek[week]?.[playerId]
      ?? this.viewerPlannedPlayersByWeek[week]?.[playerId]
      ?? null;
  }

  isViewerSelectedComparableEstimated(playerId: number): boolean {
    const week = this.getViewerPlayerSelectedWeek(playerId);
    if (!week) {
      return false;
    }
    return !this.viewerRealPlayersByWeek[week]?.[playerId] && !!this.viewerProjectedPlayersByWeek[week]?.[playerId];
  }

  private getViewerDefaultSelectedWeek(): number {
    const lastRealWeek = [...this.viewerStageComparisons]
      .reverse()
      .find(comparison => comparison.actualTypeId != null)?.offsetWeek ?? null;
    if (lastRealWeek != null) {
      return lastRealWeek;
    }
    return this.viewerStageComparisons[0]?.offsetWeek ?? 0;
  }


  private getViewerStageIndexForWeek(week: number): number | null {
    if (week <= 0 || this.viewerPlannedSegments.length === 0) {
      return null;
    }
    for (let i = 0; i < this.viewerPlannedSegments.length; i++) {
      const segment = this.viewerPlannedSegments[i];
      if (week >= segment.startWeek && week < segment.startWeek + segment.weeks) {
        return i;
      }
    }
    return this.viewerPlannedSegments.length - 1;
  }

  getViewerPath(row: ViewerPlayerRow, values: Array<number | null>): string {
    const maxHtms = row.maxHtms > 0 ? row.maxHtms : 1;
    const totalWeeks = this.viewerTotalWeeks;
    if (totalWeeks <= 0) {
      return '';
    }
    const points: Array<{x: number; y: number; defined: boolean}> = [];
    const initialHtms = this.getPlayerHtmsValue(row.initialPlayer);
    if (initialHtms != null) {
      points.push({x: 0, y: this.mapViewerHtmsToY(initialHtms, maxHtms), defined: true});
    } else {
      points.push({x: 0, y: 100, defined: false});
    }
    for (let i = 0; i < totalWeeks; i++) {
      const value = values[i] ?? null;
      points.push({
        x: ((i + 1) / totalWeeks) * 100,
        y: value != null ? this.mapViewerHtmsToY(value, maxHtms) : 100,
        defined: value != null
      });
    }
    let path = '';
    for (const point of points) {
      if (!point.defined) {
        continue;
      }
      path += path ? ` L ${point.x} ${point.y}` : `M ${point.x} ${point.y}`;
    }
    return path;
  }

  private mapViewerHtmsToY(value: number, maxHtms: number): number {
    const ratio = Math.max(0, Math.min(1, value / maxHtms));
    return 94 - (ratio * 88);
  }

  private ensureVisibleBestFormationCriteria(): void {
    if (!this.bestFormationCriteriaOptions.includes(this.bestFormationCriteria)) {
      this.bestFormationCriteria = 'HATSTATS';
    }
  }

  getCriteriaLabel(criteria: BestFormationCriteria): string {
    switch (criteria) {
      case 'HATSTATS':
        return this.translateService.instant('ehm.criteria-hatstats');
      case 'PEASO_STATS':
        return this.translateService.instant('ehm.criteria-peaso');
      case 'MIDFIELD':
        return this.translateService.instant('ht.rating-sector-midfield');
      case 'MIDFIELD3':
        return this.translateService.instant('ehm.criteria-midfield-hatstats');
      case 'DEFENSE':
        return this.translateService.instant('ehm.criteria-defense-hatstats');
      case 'ATTACK':
        return this.translateService.instant('ehm.criteria-attack-hatstats');
      case 'RIGHT_DEFENSE':
        return this.translateService.instant('ht.rating-sector-rightdefense');
      case 'CENTRAL_DEFENSE':
        return this.translateService.instant('ht.rating-sector-centraldefense');
      case 'LEFT_DEFENSE':
        return this.translateService.instant('ht.rating-sector-leftdefense');
      case 'RIGHT_ATTACK':
        return this.translateService.instant('ht.rating-sector-rightattack');
      case 'CENTRAL_ATTACK':
        return this.translateService.instant('ht.rating-sector-centralattack');
      case 'LEFT_ATTACK':
        return this.translateService.instant('ht.rating-sector-leftattack');
      default:
        return criteria;
    }
  }

  getFixedFormationOptionLabel(option: FixedFormationOption): string {
    return option.name;
  }

  getTacticTranslationKey(tactic: MatchDetail['tactic']): string {
    switch (tactic) {
      case 'NORMAL':
        return 'ht.tactic-types-0';
      case 'PRESSING':
        return 'ht.tactic-types-1';
      case 'COUNTER_ATTACKS':
        return 'ht.tactic-types-2';
      case 'ATTACK_IN_THE_MIDDLE':
        return 'ht.tactic-types-3';
      case 'ATTACK_IN_WINGS':
        return 'ht.tactic-types-4';
      case 'PLAY_CREATIVELY':
        return 'ht.tactic-types-7';
      case 'LONG_SHOTS':
        return 'ht.tactic-types-8';
      default:
        return 'ht.tactic-types-0';
    }
  }

  getTeamAttitudeTranslationKey(teamAttitude: MatchDetail['teamAttitude']): string {
    switch (teamAttitude) {
      case 'PIC':
        return 'ht.team-attitude--1';
      case 'PIN':
        return 'ht.team-attitude-0';
      case 'MOTS':
        return 'ht.team-attitude-1';
      default:
        return 'ht.team-attitude-0';
    }
  }

  getTeamSpiritTranslationKey(teamSpirit: MatchDetail['teamSpirit']): string {
    const indexBySpirit: Record<MatchDetail['teamSpirit'], number> = {
      LIKE_THE_COLD_WAR: 0,
      MURDEROUS: 1,
      FURIOUS: 2,
      IRRITATED: 3,
      COMPOSED: 4,
      CALM: 5,
      CONTENT: 6,
      SATISFIED: 7,
      DELIRIOUS: 8,
      WALKING_ON_CLOUDS: 9,
      PARADISE_ON_EARTH: 10
    };
    return `ht.team-spirit-${indexBySpirit[teamSpirit]}`;
  }

  getTeamConfidenceTranslationKey(teamConfidence: MatchDetail['teamConfidence']): string {
    const indexByConfidence: Record<MatchDetail['teamConfidence'], number> = {
      NON_EXISTENT: 0,
      DISASTROUS: 1,
      WRETCHED: 2,
      POOR: 3,
      DECENT: 4,
      STRONG: 5,
      WONDERFUL: 6,
      SLIGHTLY_EXAGGERATED: 7,
      EXAGGERATED: 8,
      COMPLETELY_EXAGGERATED: 9
    };
    return `ht.confidence-${indexByConfidence[teamConfidence]}`;
  }

  getSideMatchLabel(sideMatch: MatchDetail['sideMatch']): string {
    switch (sideMatch) {
      case 'HOME':
        return this.translateService.instant('ehm.stadium-home');
      case 'AWAY_DERBY':
        return this.translateService.instant('ehm.stadium-derby');
      case 'AWAY':
        return this.translateService.instant('ehm.stadium-away');
      default:
        return sideMatch;
    }
  }

  getStyleOfPlayLabel(value: number): string {
    if (value === 0) {
      return this.translateService.instant('ehm.style-neutral');
    }
    const abs = Math.abs(value);
    return value < 0
      ? `${abs}% ${this.translateService.instant('ehm.style-defensive')}`
      : `${abs}% ${this.translateService.instant('ehm.style-offensive')}`;
  }

  getBestFormationPlayers(): Array<{left: number; top: number; shortName: string; tooltip: string}> {
    const formation = this.getActiveFormationRating();
    if (!formation?.players?.length) {
      return [];
    }
    return formation.players.map(playerRating => {
      const role = this.getPositionRole(playerRating.position);
      const coordinates = this.getRoleCoordinates(role);
      return {
        left: coordinates.left,
        top: coordinates.top,
        shortName: this.getPlayerShortName(playerRating.playerId),
        tooltip: this.getPlayerTooltip(playerRating.playerId)
      };
    });
  }

  getLineupTrapPoints(trap: LineupTrap): string {
    return trap.points.map(point => `${point.x},${point.y}`).join(' ');
  }

  getLineupDirectionMarkers(): LineupDirectionMarker[] {
    const formation = this.getActiveFormationRating();
    if (!formation?.players?.length) {
      return [];
    }
    const markers: LineupDirectionMarker[] = [];
    const used = new Set<string>();
    for (const playerRating of formation.players) {
      const role = this.getPositionRole(playerRating.position);
      const behaviour = this.getPositionBehaviour(playerRating.position);
      const trapId = this.roleTrapByRole[role];
      if (!trapId) {
        continue;
      }
      const trap = this.lineupTraps.find(item => item.id === trapId);
      if (!trap) {
        continue;
      }
      const sides = this.getTrapSidesForBehaviour(role, behaviour, trap);
      for (const side of sides) {
        const markerKey = `${trapId}-${side}`;
        if (used.has(markerKey)) {
          continue;
        }
        used.add(markerKey);
        const band = this.buildBandPolygon(trap.points, side, this.lineupBandWidth);
        const triangle = this.buildTrianglePolygon(trap.points, side, this.lineupTriangleHeight);
        if (band && triangle) {
          markers.push({band, triangle});
        }
      }
    }
    return markers;
  }

  getRatingZoneTrapPoints(trap: RatingZoneTrap): string {
    return trap.points.map(point => `${point.x},${point.y}`).join(' ');
  }

  getRatingZoneTrapCenter(trap: RatingZoneTrap): {left: number; top: number} {
    const avgX = trap.points.reduce((sum, point) => sum + point.x, 0) / trap.points.length;
    const avgY = trap.points.reduce((sum, point) => sum + point.y, 0) / trap.points.length;
    return {
      left: (avgX / 650) * 100,
      top: (avgY / 340) * 100
    };
  }

  getBestFormationZoneValue(zoneId: string): number | null {
    const rating = this.getActiveFormationRating()?.rating;
    switch (zoneId) {
      case 'LEFT_DEFENSE':
        return rating?.leftDefense ?? null;
      case 'CENTRAL_DEFENSE':
        return rating?.centralDefense ?? null;
      case 'RIGHT_DEFENSE':
        return rating?.rightDefense ?? null;
      case 'MIDFIELD':
        return rating?.midfield ?? null;
      case 'LEFT_ATTACK':
        return rating?.leftAttack ?? null;
      case 'CENTRAL_ATTACK':
        return rating?.centralAttack ?? null;
      case 'RIGHT_ATTACK':
        return rating?.rightAttack ?? null;
      default:
        return null;
    }
  }

  getBestFormationSummary(): string {
    const formation = this.getActiveFormationRating();
    if (!formation) {
      return '-';
    }
    return formation.formation;
  }

  getDisplayedFormationWeekText(): string {
    const week = this.getDisplayedFormationWeek();
    return `${this.translateService.instant('ehm.week')}: ${week != null && week > 0 ? week : '-'}`;
  }

  getDisplayedFormationSeasonWeekText(): string {
    const seasonWeek = this.getDisplayedFormationSeasonWeek();
    if (!seasonWeek) {
      return '-';
    }
    return `${this.translateService.instant('ehm.season')} ${seasonWeek.season} ${this.translateService.instant('ehm.week')} ${seasonWeek.week}`;
  }

  getDisplayedFormationDate(): Date | null {
    const displayedWeek = this.getDisplayedFormationWeek();
    const endWeek = this.endWeekInfo;
    const weekCount = this.getPlannerWeekCount();
    if (!displayedWeek || displayedWeek <= 0 || !endWeek || weekCount <= 0 || !endWeek.date) {
      return null;
    }
    const endDate = new Date(endWeek.date);
    if (Number.isNaN(endDate.getTime())) {
      return null;
    }
    const offsetFromEnd = weekCount - displayedWeek;
    endDate.setUTCDate(endDate.getUTCDate() - (offsetFromEnd * 7));
    return endDate;
  }

  getBestFormationWeekText(): string {
    const bestWeek = this.teamTrainingResponse?.bestWeek;
    return `${this.translateService.instant('ehm.best-week')}: ${bestWeek != null && bestWeek > 0 ? bestWeek : '-'}`;
  }

  getBestFormationHatStatsPoints(): HatStatsChartPoint[] {
    return this.getBestFormationSelectedCriteriaGeometry().points;
  }

  getBestFormationHatStatsPath(): string {
    return this.getBestFormationSelectedCriteriaGeometry().path;
  }

  getBestFormationPrimeRanges(): Array<{leftPercent: number; widthPercent: number}> {
    const weekCount = this.getPlannerWeekCount();
    if (weekCount <= 0) {
      return [];
    }
    const primeWeeks = this.getBestFormationPrimeWeeks(weekCount);
    if (primeWeeks.length === 0) {
      return [];
    }
    const percentPerWeek = 100 / weekCount;
    const ranges: Array<{leftPercent: number; widthPercent: number}> = [];
    let start = primeWeeks[0];
    let prev = primeWeeks[0];
    for (let i = 1; i < primeWeeks.length; i++) {
      const week = primeWeeks[i];
      if (week === prev + 1) {
        prev = week;
        continue;
      }
      ranges.push({
        leftPercent: (start - 1) * percentPerWeek,
        widthPercent: (prev - start + 1) * percentPerWeek
      });
      start = week;
      prev = week;
    }
    ranges.push({
      leftPercent: (start - 1) * percentPerWeek,
      widthPercent: (prev - start + 1) * percentPerWeek
    });
    return ranges;
  }

  getBestFormationRelevantStats(): Array<{criteria: BestFormationCriteria; label: string; value: number | null}> {
    const rating = this.getActiveFormationRating()?.rating;
    return this.bestFormationCriteriaOptions.map(criteria => ({
      criteria,
      label: this.getCriteriaLabel(criteria),
      value: this.getRatingValueByCriteria(criteria, rating)
    }));
  }

  getDisplayedWeekSalary(): number | null {
    const week = this.getDisplayedFormationWeek() ?? this.latestResponseWeek;
    if (!week || week <= 0) {
      return null;
    }
    const weekPlayers = this.teamTrainingResponse?.weekPlayers?.[week] ?? [];
    if (!weekPlayers.length) {
      return null;
    }
    return weekPlayers.reduce((sum, player) => sum + (player.salary ?? 0), 0);
  }

  private getRatingValueByCriteria(criteria: BestFormationCriteria, rating: FormationRating['rating'] | undefined): number | null {
    switch (criteria) {
      case 'HATSTATS':
        return rating?.hatStats ?? null;
      case 'PEASO_STATS':
        return rating?.peasoStats ?? null;
      case 'MIDFIELD':
        return rating?.midfield ?? null;
      case 'MIDFIELD3':
        return rating?.midfield3 ?? null;
      case 'DEFENSE':
        return rating?.defense ?? null;
      case 'ATTACK':
        return rating?.attack ?? null;
      case 'RIGHT_DEFENSE':
        return rating?.rightDefense ?? null;
      case 'CENTRAL_DEFENSE':
        return rating?.centralDefense ?? null;
      case 'LEFT_DEFENSE':
        return rating?.leftDefense ?? null;
      case 'RIGHT_ATTACK':
        return rating?.rightAttack ?? null;
      case 'CENTRAL_ATTACK':
        return rating?.centralAttack ?? null;
      case 'LEFT_ATTACK':
        return rating?.leftAttack ?? null;
      default:
        return null;
    }
  }

  getBestFormationZoneRows(): Array<{labelKey: string; value: number | null}> {
    const rating = this.getActiveFormationRating()?.rating;
    return [
      {labelKey: 'ht.rating-sector-leftdefense', value: rating?.leftDefense ?? null},
      {labelKey: 'ht.rating-sector-centraldefense', value: rating?.centralDefense ?? null},
      {labelKey: 'ht.rating-sector-rightdefense', value: rating?.rightDefense ?? null},
      {labelKey: 'ht.rating-sector-midfield', value: rating?.midfield ?? null},
      {labelKey: 'ht.rating-sector-leftattack', value: rating?.leftAttack ?? null},
      {labelKey: 'ht.rating-sector-centralattack', value: rating?.centralAttack ?? null},
      {labelKey: 'ht.rating-sector-rightattack', value: rating?.rightAttack ?? null}
    ];
  }

  isBestFormationPrimeHover(): boolean {
    const hoveredWeek = this.getHoveredFormationWeek();
    if (hoveredWeek == null) {
      return false;
    }
    const weekCount = this.getPlannerWeekCount();
    if (weekCount <= 0) {
      return false;
    }
    return this.getBestFormationPrimeWeeks(weekCount).includes(hoveredWeek);
  }

  private getFormationRatingForWeek(week: number | null | undefined): FormationRating | null {
    if (!week || week <= 0) {
      return null;
    }
    return this.teamTrainingResponse?.weekFormationRatings?.[week] ?? null;
  }

  private getBestFormationSelectedCriteriaSeries(): Array<{week: number; value: number}> {
    const weekCount = this.getPlannerWeekCount();
    if (weekCount <= 0) {
      return [];
    }
    const series: Array<{week: number; value: number}> = [];
    for (let week = 1; week <= weekCount; week++) {
      const value = this.getRatingValueByCriteria(this.bestFormationCriteria, this.getFormationRatingForWeek(week)?.rating);
      if (typeof value !== 'number' || !Number.isFinite(value)) {
        continue;
      }
      series.push({week, value});
    }
    return series;
  }

  private getBestFormationSelectedCriteriaGeometry(): {points: HatStatsChartPoint[]; path: string} {
    const weekCount = this.getPlannerWeekCount();
    if (weekCount <= 0) {
      return {points: [], path: ''};
    }
    const series = this.getBestFormationSelectedCriteriaSeries();
    if (!series.length) {
      return {points: [], path: ''};
    }
    const min = Math.min(...series.map(item => item.value));
    const max = Math.max(...series.map(item => item.value));
    const bestWeek = this.teamTrainingResponse?.bestWeek ?? null;
    const hoveredWeek = this.getHoveredFormationWeek();
    const points: HatStatsChartPoint[] = series.map(item => ({
      week: item.week,
      value: item.value,
      xPercent: this.getWeekPercent(item.week, weekCount),
      yPercent: this.getHatStatsYPercent(item.value, min, max),
      isPrime: bestWeek != null && bestWeek > 0 && item.week === bestWeek,
      isHover: hoveredWeek != null && item.week === hoveredWeek
    }));
    let path = '';
    let previousWeek = -1;
    points.forEach(point => {
      const prefix = previousWeek > 0 && point.week === previousWeek + 1 ? 'L' : 'M';
      path += `${path ? ' ' : ''}${prefix} ${point.xPercent} ${point.yPercent}`;
      previousWeek = point.week;
    });
    return {points, path};
  }

  private getBestFormationPrimeWeeks(weekCount: number): number[] {
    if (weekCount <= 0) {
      return [];
    }
    const bestValue = this.getRatingValueByCriteria(this.bestFormationCriteria, this.teamTrainingResponse?.bestFormationRating?.rating);
    if (typeof bestValue !== 'number' || !Number.isFinite(bestValue)) {
      return [];
    }
    const primeWeeks: number[] = [];
    for (let week = 1; week <= weekCount; week++) {
      const weekValue = this.getRatingValueByCriteria(this.bestFormationCriteria, this.getFormationRatingForWeek(week)?.rating);
      if (typeof weekValue === 'number' && Number.isFinite(weekValue) && weekValue === bestValue) {
        primeWeeks.push(week);
      }
    }
    return primeWeeks;
  }

  private getWeekPercent(week: number, weekCount: number): number {
    if (weekCount <= 1) {
      return 50;
    }
    return ((week - 1) / (weekCount - 1)) * 100;
  }

  private getHatStatsYPercent(value: number, min: number, max: number): number {
    if (!Number.isFinite(value) || !Number.isFinite(min) || !Number.isFinite(max) || max <= min) {
      return 50;
    }
    const normalized = (value - min) / (max - min);
    return 90 - (normalized * 80);
  }

  private getHoveredFormationWeek(): number | null {
    const hoveredWeek = this.bestFormationTimelineHoverWeek;
    if (!hoveredWeek || hoveredWeek <= 0) {
      return null;
    }
    return this.getFormationRatingForWeek(hoveredWeek) ? hoveredWeek : null;
  }

  private getDisplayedFormationWeek(): number | null {
    const hoveredWeek = this.getHoveredFormationWeek();
    if (hoveredWeek != null) {
      return hoveredWeek;
    }
    const bestWeek = this.teamTrainingResponse?.bestWeek;
    if (bestWeek != null && bestWeek > 0) {
      return bestWeek;
    }
    const weekKeys = Object.keys(this.teamTrainingResponse?.weekFormationRatings ?? {})
      .map(value => Number(value))
      .filter(value => Number.isFinite(value) && value > 0);
    if (weekKeys.length === 0) {
      return null;
    }
    return Math.max(...weekKeys);
  }

  private getDisplayedFormationSeasonWeek(): {season: number; week: number} | null {
    const displayedWeek = this.getDisplayedFormationWeek();
    const endWeek = this.endWeekInfo;
    const weekCount = this.getPlannerWeekCount();
    if (!displayedWeek || displayedWeek <= 0 || !endWeek || weekCount <= 0) {
      return null;
    }
    const offsetFromEnd = weekCount - displayedWeek;
    return this.shiftSeasonWeek(endWeek.season, endWeek.week, -offsetFromEnd);
  }

  private shiftSeasonWeek(season: number, week: number, deltaWeeks: number): {season: number; week: number} | null {
    if (!Number.isFinite(season) || !Number.isFinite(week) || !Number.isFinite(deltaWeeks)) {
      return null;
    }
    const absoluteWeek = (Math.trunc(season) * 16) + (Math.trunc(week) - 1) + Math.trunc(deltaWeeks);
    if (absoluteWeek < 0) {
      return null;
    }
    return {
      season: Math.floor(absoluteWeek / 16),
      week: (absoluteWeek % 16) + 1
    };
  }

  private getActiveFormationRating(): FormationRating | null {
    const hoveredWeek = this.getHoveredFormationWeek();
    if (hoveredWeek != null) {
      return this.getFormationRatingForWeek(hoveredWeek);
    }
    if (this.teamTrainingResponse?.bestFormationRating) {
      return this.teamTrainingResponse.bestFormationRating;
    }
    const displayedWeek = this.getDisplayedFormationWeek();
    return this.getFormationRatingForWeek(displayedWeek);
  }

  private getPositionRole(position: string | {role?: string} | null | undefined): string {
    if (!position) {
      return 'UNKNOWN';
    }
    if (typeof position !== 'string') {
      return position.role ?? 'UNKNOWN';
    }
    if (position.includes('_')) {
      return position;
    }
    const roleByPosition: Record<string, string> = {
      KP: 'KEEPER',
      MCD: 'MIDDLE_CENTRAL_DEFENDER',
      MCDO: 'MIDDLE_CENTRAL_DEFENDER',
      RCD: 'RIGHT_CENTRAL_DEFENDER',
      RCDO: 'RIGHT_CENTRAL_DEFENDER',
      RCDTW: 'RIGHT_CENTRAL_DEFENDER',
      LCD: 'LEFT_CENTRAL_DEFENDER',
      LCDO: 'LEFT_CENTRAL_DEFENDER',
      LCDTW: 'LEFT_CENTRAL_DEFENDER',
      RB: 'RIGHT_BACK',
      RBD: 'RIGHT_BACK',
      RBO: 'RIGHT_BACK',
      RBTM: 'RIGHT_BACK',
      LB: 'LEFT_BACK',
      LBD: 'LEFT_BACK',
      LBO: 'LEFT_BACK',
      LBTM: 'LEFT_BACK',
      RW: 'RIGHT_WINGER',
      RWD: 'RIGHT_WINGER',
      RWO: 'RIGHT_WINGER',
      RWTM: 'RIGHT_WINGER',
      LW: 'LEFT_WINGER',
      LWD: 'LEFT_WINGER',
      LWO: 'LEFT_WINGER',
      LWTM: 'LEFT_WINGER',
      MIM: 'MIDDLE_INNER_MIDFIELD',
      MIMD: 'MIDDLE_INNER_MIDFIELD',
      MIMO: 'MIDDLE_INNER_MIDFIELD',
      RIM: 'RIGHT_INNER_MIDFIELD',
      RIMD: 'RIGHT_INNER_MIDFIELD',
      RIMO: 'RIGHT_INNER_MIDFIELD',
      RIMTW: 'RIGHT_INNER_MIDFIELD',
      LIM: 'LEFT_INNER_MIDFIELD',
      LIMD: 'LEFT_INNER_MIDFIELD',
      LIMO: 'LEFT_INNER_MIDFIELD',
      LIMTW: 'LEFT_INNER_MIDFIELD',
      MFW: 'MIDDLE_FORWARD',
      MFWD: 'MIDDLE_FORWARD',
      RFW: 'RIGHT_FORWARD',
      RFWD: 'RIGHT_FORWARD',
      RFWTW: 'RIGHT_FORWARD',
      LFW: 'LEFT_FORWARD',
      LFWD: 'LEFT_FORWARD',
      LFWTW: 'LEFT_FORWARD'
    };
    return roleByPosition[position] ?? position;
  }

  private getPositionBehaviour(position: string | {behaviour?: string} | null | undefined): string {
    if (!position) {
      return 'UNKNOWN';
    }
    if (typeof position !== 'string') {
      return position.behaviour ?? 'UNKNOWN';
    }
    const behaviourByPosition: Record<string, string> = {
      MCDO: 'OFFENSIVE',
      RCDO: 'OFFENSIVE',
      RCDTW: 'TOWARDS_WING',
      LCDO: 'OFFENSIVE',
      LCDTW: 'TOWARDS_WING',
      RBD: 'DEFENSIVE',
      RBO: 'OFFENSIVE',
      RBTM: 'TOWARDS_MIDDLE',
      LBD: 'DEFENSIVE',
      LBO: 'OFFENSIVE',
      LBTM: 'TOWARDS_MIDDLE',
      RWD: 'DEFENSIVE',
      RWO: 'OFFENSIVE',
      RWTM: 'TOWARDS_MIDDLE',
      LWD: 'DEFENSIVE',
      LWO: 'OFFENSIVE',
      LWTM: 'TOWARDS_MIDDLE',
      MIMD: 'DEFENSIVE',
      MIMO: 'OFFENSIVE',
      RIMD: 'DEFENSIVE',
      RIMO: 'OFFENSIVE',
      RIMTW: 'TOWARDS_WING',
      LIMD: 'DEFENSIVE',
      LIMO: 'OFFENSIVE',
      LIMTW: 'TOWARDS_WING',
      MFWD: 'DEFENSIVE',
      RFWD: 'DEFENSIVE',
      RFWTW: 'TOWARDS_WING',
      LFWD: 'DEFENSIVE',
      LFWTW: 'TOWARDS_WING'
    };
    return behaviourByPosition[position] ?? 'NORMAL';
  }

  private getRoleCoordinates(role: string): {left: number; top: number} {
    const trapId = this.roleTrapByRole[role];
    const trap = this.lineupTraps.find(item => item.id === trapId);
    if (!trap) {
      return {left: 50, top: 50};
    }
    const avgX = trap.points.reduce((sum, point) => sum + point.x, 0) / trap.points.length;
    const avgY = trap.points.reduce((sum, point) => sum + point.y, 0) / trap.points.length;
    return {
      left: (avgX / 650) * 100,
      top: (avgY / 340) * 100
    };
  }

  private getTrapSidesForBehaviour(role: string, behaviour: string, trap: LineupTrap): number[] {
    switch (behaviour) {
      case 'OFFENSIVE':
        if (this.isInvertedVerticalDirectionRole(role)) {
          return [2];
        }
        if (this.isDefenderRole(role)) {
          return [2];
        }
        return [0];
      case 'DEFENSIVE':
        if (this.isInvertedVerticalDirectionRole(role)) {
          return [0];
        }
        if (this.isForwardRole(role)) {
          return [0];
        }
        return [2];
      case 'TOWARDS_MIDDLE': {
        const centerX = trap.points.reduce((sum, point) => sum + point.x, 0) / trap.points.length;
        if (centerX < 325) {
          return [1];
        }
        if (centerX > 325) {
          return [3];
        }
        return [0];
      }
      case 'TOWARDS_WING': {
        const centerX = trap.points.reduce((sum, point) => sum + point.x, 0) / trap.points.length;
        if (centerX < 325) {
          return [3];
        }
        if (centerX > 325) {
          return [1];
        }
        return [1, 3];
      }
      default:
        return [];
    }
  }

  private isForwardRole(role: string): boolean {
    return role.endsWith('FORWARD');
  }

  private isDefenderRole(role: string): boolean {
    return role.endsWith('BACK') || role.endsWith('DEFENDER');
  }

  private isInvertedVerticalDirectionRole(role: string): boolean {
    return role.endsWith('BACK')
      || role.endsWith('WINGER')
      || role === 'MIDDLE_INNER_MIDFIELD'
      || role === 'RIGHT_INNER_MIDFIELD'
      || role === 'LEFT_INNER_MIDFIELD';
  }

  private buildBandPolygon(points: LineupPoint[], sideIndex: number, width: number): string | null {
    if (points.length < 4) {
      return null;
    }
    const count = points.length;
    const p0 = points[sideIndex % count];
    const p1 = points[(sideIndex + 1) % count];
    const dx = p1.x - p0.x;
    const dy = p1.y - p0.y;
    const length = Math.hypot(dx, dy);
    if (!Number.isFinite(length) || length === 0) {
      return null;
    }
    const leftNormal = {x: -dy / length, y: dx / length};
    const mid = {x: (p0.x + p1.x) / 2, y: (p0.y + p1.y) / 2};
    const probe = {x: mid.x + leftNormal.x * width, y: mid.y + leftNormal.y * width};
    const inward = this.isPointInPolygon(probe, points) ? leftNormal : {x: -leftNormal.x, y: -leftNormal.y};
    const offsetX = inward.x * width;
    const offsetY = inward.y * width;
    const o0 = {x: p0.x + offsetX, y: p0.y + offsetY};
    const o1 = {x: p1.x + offsetX, y: p1.y + offsetY};
    const prev = points[(sideIndex - 1 + count) % count];
    const next = points[(sideIndex + 2) % count];
    const i0 = this.intersectLines(o0, o1, prev, p0);
    const i1 = this.intersectLines(o0, o1, p1, next);
    if (!i0 || !i1) {
      return `${p0.x},${p0.y} ${p1.x},${p1.y} ${o1.x},${o1.y} ${o0.x},${o0.y}`;
    }
    return `${p0.x},${p0.y} ${p1.x},${p1.y} ${i1.x},${i1.y} ${i0.x},${i0.y}`;
  }

  private buildTrianglePolygon(points: LineupPoint[], sideIndex: number, height: number): string | null {
    if (points.length < 3) {
      return null;
    }
    const count = points.length;
    const p0 = points[sideIndex % count];
    const p1 = points[(sideIndex + 1) % count];
    const dx = p1.x - p0.x;
    const dy = p1.y - p0.y;
    const length = Math.hypot(dx, dy);
    if (!Number.isFinite(length) || length === 0) {
      return null;
    }
    const ux = dx / length;
    const uy = dy / length;
    const leftNormal = {x: -uy, y: ux};
    const mid = {x: (p0.x + p1.x) / 2, y: (p0.y + p1.y) / 2};
    const probe = {x: mid.x + leftNormal.x * height, y: mid.y + leftNormal.y * height};
    const inward = this.isPointInPolygon(probe, points) ? leftNormal : {x: -leftNormal.x, y: -leftNormal.y};
    const outward = {x: -inward.x, y: -inward.y};
    const tip = {x: mid.x + outward.x * height, y: mid.y + outward.y * height};
    return `${p0.x},${p0.y} ${p1.x},${p1.y} ${tip.x},${tip.y}`;
  }

  private isPointInPolygon(point: LineupPoint, polygon: LineupPoint[]): boolean {
    let inside = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
      const xi = polygon[i].x;
      const yi = polygon[i].y;
      const xj = polygon[j].x;
      const yj = polygon[j].y;
      const intersect = ((yi > point.y) !== (yj > point.y))
        && (point.x < (((xj - xi) * (point.y - yi)) / (yj - yi) + xi));
      if (intersect) {
        inside = !inside;
      }
    }
    return inside;
  }

  private intersectLines(a1: LineupPoint, a2: LineupPoint, b1: LineupPoint, b2: LineupPoint): LineupPoint | null {
    const x1 = a1.x;
    const y1 = a1.y;
    const x2 = a2.x;
    const y2 = a2.y;
    const x3 = b1.x;
    const y3 = b1.y;
    const x4 = b2.x;
    const y4 = b2.y;
    const denom = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4);
    if (!Number.isFinite(denom) || denom === 0) {
      return null;
    }
    const det1 = x1 * y2 - y1 * x2;
    const det2 = x3 * y4 - y3 * x4;
    const px = (det1 * (x3 - x4) - (x1 - x2) * det2) / denom;
    const py = (det1 * (y3 - y4) - (y1 - y2) * det2) / denom;
    return {x: px, y: py};
  }

  private getPlayerShortName(playerId: number): string {
    const player = this.players.find(item => item.id === playerId);
    if (!player) {
      return `${playerId}`;
    }
    if (player.lastName) {
      return player.lastName.substring(0, 14);
    }
    if (player.nickName) {
      return player.nickName.substring(0, 14);
    }
    if (player.firstName) {
      return player.firstName.substring(0, 14);
    }
    return `${player.id}`;
  }

  private getPlayerTooltip(playerId: number): string {
    const player = this.players.find(item => item.id === playerId);
    if (!player) {
      return `(${playerId})`;
    }
    const name = [player.firstName, player.nickName ? `'${player.nickName}'` : '', player.lastName]
      .map(value => (value ?? '').trim())
      .filter(value => value.length > 0)
      .join(' ');
    const fullName = name || `${player.id}`;
    return `${fullName} (${player.id})`;
  }

  private mapTrainingTypeToStage(typeId: number): string {
    switch (typeId) {
      case 2:
        return 'SET_PIECES';
      case 3:
        return 'DEFENDING';
      case 4:
        return 'SCORING';
      case 5:
        return 'WINGER';
      case 6:
        return 'SCORING_SET_PIECES';
      case 7:
        return 'PASSING';
      case 8:
        return 'PLAY_MAKING';
      case 9:
        return 'GOALKEEPING';
      case 10:
        return 'PASSING_EXTENSIVE';
      case 11:
        return 'DEFENDING_EXTENSIVE';
      case 12:
        return 'WINGER_EXTENSIVE';
      default:
        throw new Error(`Unsupported training type: ${typeId}`);
    }
  }
}
