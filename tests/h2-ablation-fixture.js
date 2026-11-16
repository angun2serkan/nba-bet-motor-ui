import { ablationModels, ablationType } from '../src/h2Ablation.js';
import { h2ModelNames } from '../src/h2TestDefinitions.js';

const keys = ['h1','trend','quarters','fouls','production','deviations','margin','q4'];
const labels = ['Güncel H1','Süre trendi','Çeyrek süreleri','Fauller','Ham üretim','Kişisel sapmalar','Devre farkı','Geçmiş Q4'];
const groups = keys.map((id,index) => ({ id,label:labels[index],description:'Deney girdisi · '+labels[index],
  addBefore:'base',addAfter:'add_'+id,dropBefore:'drop_'+id,dropAfter:'full' }));
export const fixtureReport = {
  id:'65000000-1100-4000-8000-000000000012', title:'R12 · Sekiz bilgi grubu', reportType:ablationType, summary:'Test raporunun bulgusu.',
  scope:{ eligiblePlayerGames:110,commonPlayerGames:100,firstScoredDate:'2023-01-01',lastScoredDate:'2026-04-12' },
  sources:{ allocationReportId:'80000000-1000-4000-8000-000000000011' },groups,
  models:ablationModels.map(id => ({ id,label:h2ModelNames[id] })),
  decisions:groups.map(g => ({ groupId:g.id,status:'uncertain',reason:'Test aralığı sıfırı kapsıyor.' })),
};

export function fixtureSlice(season=0,group='all') {
  const commonPlayerGames = group === 'unknown' ? 0 : season ? 35 : 100;
  const eligiblePlayerGames = commonPlayerGames ? commonPlayerGames+10 : 0;
  function measures(i,op) {
    const gain = i%2 ? -i-0.5 : i+0.5;
    return { players:op ? eligiblePlayerGames : commonPlayerGames,games:4,teams:8,rawBeforeMae:170,rawAfterMae:169,
      rawGain:1,allocatedBeforeMae:170,allocatedAfterMae:170-gain,gain,low95:gain-3,high95:gain+3,
      beforeRmse:235,afterRmse:233,rmseGain:2,beforeBias:1,afterBias:-2,b2Mae:175,gainVsB2:5+gain,
      ...(op && { beforeFallbackPlayers:10,afterFallbackPlayers:10 }) };
  }
  const expected = { kind:'expected',id:'4',label:'8–10 dk',players:12,games:4,gain:2,low95:-1,high95:5,beforeBias:1,afterBias:-2,
    beforeFallbackPlayers:0,afterFallbackPlayers:0,bothLearnedPlayers:12,rawGain:2,
    operational:{players:23,games:5,gain:3,low95:-2,high95:8,beforeBias:1,afterBias:-1,
      beforeFallbackPlayers:4,afterFallbackPlayers:6,bothLearnedPlayers:17,rawGain:2} };
  const transfer = { kind:'condition',id:'recentTransfer',label:'Yeni takımda ilk beş kadro maçı',players:0,games:0,gain:null,
    low95:null,high95:null,beforeBias:null,afterBias:null,beforeFallbackPlayers:0,afterFallbackPlayers:0,bothLearnedPlayers:0,rawGain:null,
    operational:{players:7,games:3,gain:2,low95:-2,high95:6,beforeBias:0,afterBias:1,beforeFallbackPlayers:7,
      afterFallbackPlayers:7,bothLearnedPlayers:0,rawGain:0} };
  const rows = groups.flatMap((g,i) => ablationModels.flatMap((model,m) => ['add','drop'].map((mode,k) => ({
    model,groupId:g.id,mode,beforeVariant:g[mode+'Before'],afterVariant:g[mode+'After'],
    common:measures(i+m+k,false),operational:measures(i+m+k+1,true),
    breakdowns:g.id === 'trend' ? [expected,transfer] : [expected],
  }))));
  return { reportId:fixtureReport.id,season,group,metrics:{ eligiblePlayerGames,commonPlayerGames,rows,
    components:[{model:'catboost',groupId:'trend',componentId:'slope',label:'Süre eğimi',
      common:measures(2,false),operational:measures(3,true),breakdowns:[transfer]}] } };
}
