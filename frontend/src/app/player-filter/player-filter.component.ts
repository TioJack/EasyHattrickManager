import {Component, Input, OnDestroy, OnInit, ChangeDetectionStrategy} from '@angular/core';
import {PlayerFilter, PlayerInfo, ProjectTrainingPlanner, UserConfig} from '../services/model/data-response';
import { AsyncPipe } from '@angular/common';
import {UserConfigService} from '../services/user-config.service';
import {PlayService, ViewMode} from '../services/play.service';
import {TranslatePipe} from '@ngx-translate/core';
import {FirstCapitalizePipe} from '../pipes/first-capitalize.pipe';
import {combineLatest, map, Observable} from 'rxjs';

@Component({
  selector: 'app-player-filter',
  standalone: true,
  imports: [
    AsyncPipe,
    TranslatePipe,
    FirstCapitalizePipe
],
  templateUrl: './player-filter.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ['./player-filter.component.scss']
})
export class PlayerFilterComponent implements OnInit, OnDestroy {
  @Input() players: PlayerInfo[] | undefined;
  readonly currentWeekPlayerIds$: Observable<Set<number> | null>;
  projectName: string = '';
  filter: PlayerFilter = {mode: 'exclusive', playerIds: []};
  selectedPlayerIds = new Set<number>();
  viewMode: ViewMode = 'players';
  private persistDebounceTimer: number | null = null;
  private pendingConfigToSave: UserConfig | null = null;
  private readonly persistDebounceMs = 300;

  constructor(
    private playService: PlayService,
    private userConfigService: UserConfigService) {
    this.currentWeekPlayerIds$ = combineLatest([
      playService.selectedTeam$, playService.selectedSeason$, playService.selectedWeek$
    ]).pipe(map(([team, season, week]) => {
      const selectedWeek = team?.weeklyData.find(entry => entry.season === season && entry.week === week);
      return selectedWeek?.players ? new Set(selectedWeek.players.map(player => player.id)) : null;
    }));
  }

  ngOnInit(): void {
    this.playService.viewMode$.subscribe(mode => {
      this.viewMode = mode;
      this.loadFilterFromSelection();
    });
    this.playService.selectedProject$.subscribe(project => {
      if (project) {
        this.projectName = project.name;
        this.loadFilterFromSelection();
      }
    });
  }

  ngOnDestroy(): void {
    if (this.persistDebounceTimer != null) {
      window.clearTimeout(this.persistDebounceTimer);
      this.persistDebounceTimer = null;
    }
    if (this.pendingConfigToSave) {
      this.playService.update();
      this.userConfigService.saveUserConfig(this.pendingConfigToSave);
      this.pendingConfigToSave = null;
    }
  }

  onFilterModeChange(newMode: string): void {
    this.filter.mode = newMode as 'inclusive' | 'exclusive';
    this.persistFilter();
  }

  onPlayerChange(player: PlayerInfo, event: Event): void {
    const isChecked = (event.target as HTMLInputElement).checked;
    if (isChecked) {
      this.selectedPlayerIds.add(player.id);
    } else {
      this.selectedPlayerIds.delete(player.id);
    }
    this.filter.playerIds = Array.from(this.selectedPlayerIds);
    this.persistFilter();
  }

  selectAll(): void {
    const allIds = (this.players ?? []).map(p => p.id);
    this.filter.playerIds = [...allIds];
    this.refreshSelectedIds();
    this.persistFilter();
  }

  deselectAll(): void {
    this.filter.playerIds = [];
    this.refreshSelectedIds();
    this.persistFilter();
  }

  invertSelection(): void {
    const all = new Set((this.players ?? []).map(p => p.id));
    const selected = new Set(this.filter.playerIds);
    const inverted: number[] = [];
    all.forEach(id => {
      if (!selected.has(id)) {
        inverted.push(id);
      }
    });
    this.filter.playerIds = inverted;
    this.refreshSelectedIds();
    this.persistFilter();
  }

  isPlayerSelected(playerId: number): boolean {
    return this.selectedPlayerIds.has(playerId);
  }

  trackByPlayerId(_index: number, player: PlayerInfo): number {
    return player.id;
  }

  private persistFilter(): void {
    const currentConfig = this.userConfigService.getUserConfig();
    if (!currentConfig) {
      return;
    }
    const updatedConfig = {...currentConfig};
    const activeProject = updatedConfig.projects.find(
      (project) => project.name === this.projectName && project.teamId === this.playService.getSelectedProject()?.teamId
    );
    if (activeProject) {
      if (this.viewMode === 'training-planner') {
        activeProject.planner = this.ensurePlanner(activeProject.planner);
        activeProject.planner.filter = {
          mode: this.filter.mode ?? 'exclusive',
          playerIds: [...this.filter.playerIds]
        };
      } else {
        if (!activeProject.filter) {
          activeProject.filter = {mode: this.filter.mode, playerIds: []};
        }
        activeProject.filter.playerIds = [...this.filter.playerIds];
        activeProject.filter.mode = this.filter.mode ?? 'exclusive';
      }
    }
    this.userConfigService.setUserConfig(updatedConfig);
    if (activeProject) {
      this.playService.updateSelectedProject(activeProject);
    }
    this.scheduleSave(updatedConfig);
  }

  private refreshSelectedIds(): void {
    this.selectedPlayerIds = new Set(this.filter.playerIds ?? []);
  }

  private loadFilterFromSelection(): void {
    const project = this.playService.getSelectedProject();
    if (!project) {
      return;
    }
    const activeFilter = this.viewMode === 'training-planner'
      ? project.planner?.filter
      : project.filter;
    if (!activeFilter) {
      this.filter = {mode: 'exclusive', playerIds: []};
    } else {
      this.filter = {
        mode: activeFilter.mode ?? 'exclusive',
        playerIds: [...(activeFilter.playerIds ?? [])]
      };
    }
    this.refreshSelectedIds();
  }

  private ensurePlanner(planner?: ProjectTrainingPlanner): ProjectTrainingPlanner {
    return planner ?? {
      trainingPlans: [],
      trainingPlanPercents: {},
      autoRefreshBestFormation: false,
      bestFormationCriteria: 'HATSTATS',
      matchDetail: {
        tactic: 'NORMAL',
        teamAttitude: 'PIN',
        teamSpirit: 'CALM',
        teamSubSpirit: 0.5,
        teamConfidence: 'STRONG',
        teamSubConfidence: 0.5,
        sideMatch: 'AWAY',
        styleOfPlay: 0
      }
    };
  }

  private scheduleSave(config: UserConfig): void {
    if (this.persistDebounceTimer != null) {
      window.clearTimeout(this.persistDebounceTimer);
    }
    this.pendingConfigToSave = JSON.parse(JSON.stringify(config)) as UserConfig;
    this.persistDebounceTimer = window.setTimeout(() => {
      this.playService.update();
      if (this.pendingConfigToSave) {
        this.userConfigService.saveUserConfig(this.pendingConfigToSave);
        this.pendingConfigToSave = null;
      }
      this.persistDebounceTimer = null;
    }, this.persistDebounceMs);
  }

}
