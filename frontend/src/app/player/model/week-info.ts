export interface SeasonWeek {
  season: number;
  week: number;
}

export interface WeekInfo extends SeasonWeek {
  date: string;
}
