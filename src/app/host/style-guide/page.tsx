import type { Metadata } from 'next';
import { requireHost } from '../../../lib/auth/require-host';
import { buildLadderRows, formatNaira } from '../../../lib/sessions/ladder-view';
import { AnswerSlab } from '../../../components/stage/answer-slab';
import { QuestionBar } from '../../../components/stage/question-bar';
import { CountdownRing } from '../../../components/stage/countdown-ring';
import { LadderRows } from '../../../components/stage/ladder-rows';
import { LifelineButton } from '../../../components/stage/lifeline-button';
import { AudiencePoll } from '../../../components/stage/audience-poll';
import { PatternBand } from '../../../components/stage/pattern-band';
import { Emblem } from '../../../components/stage/emblem';
import { GiantBackdrop } from '../../../components/stage/giant-backdrop';
import { lifelineKinds, normalPoll, oneHundredPoll, sampleQuestion, zeroPoll } from './fixtures';

export const metadata: Metadata = { title: 'Style guide | Humanities Giant', robots: { index: false, follow: false } };

export default async function StyleGuidePage() {
  await requireHost();
  const ladder = (position: number) => buildLadderRows({ position, status: 'question_active', lastResult: null })
    .map(row => ({ ...row, amountText: formatNaira(row.amount) }));
  const renderSlabs = (wide = false) => <div className={wide ? 'grid grid-cols-2 gap-2' : 'space-y-2'}>{(['neutral', 'selected', 'locked', 'correct', 'wrong', 'removed'] as const).map((state, index) => <AnswerSlab key={state} letter={(['A', 'B', 'C', 'D', 'A', 'B'] as const)[index] ?? 'A'} text={sampleQuestion.options[index % 4] ?? ''} state={state}/>)}</div>;
  const renderLifelines = (mode: 'available' | 'used' | 'disabled' | 'pending') => <div className="flex flex-wrap gap-2">{lifelineKinds.map(item => <LifelineButton key={item.kind} {...item} used={mode === 'used'} disabled={mode === 'disabled'} pending={mode === 'pending'}/>)}</div>;
  const renderPreview = (wide: boolean) => <div className={`relative isolate overflow-hidden border border-rule bg-ink p-4 ${wide ? 'min-h-[680px] max-w-6xl' : 'min-h-[680px] w-[360px] max-w-full'}`}><GiantBackdrop contained/><div className="relative z-10 space-y-4"><header className="flex items-center justify-between"><Emblem size="sm" decorative/><span className="text-sm text-cream-muted">Literature · Question 6</span><CountdownRing secondsLeft={12} totalSeconds={30} urgent={false}/></header><QuestionBar text={sampleQuestion.text} subject="Literature" badge="Q6 of 15"/><div className={wide ? 'grid grid-cols-[1fr_13rem] gap-4' : 'space-y-3'}><div className="space-y-3">{renderSlabs(true)}{renderLifelines('available')}<AudiencePoll bars={[...normalPoll]} notEnoughVotes={false}/></div><div className="hidden md:block"><LadderRows rows={ladder(6)}/></div></div></div></div>;
  const tokens = [['ink','Page background','bg-ink text-cream'],['forest','Slabs and panels','bg-forest text-cream'],['forest-raised','Raised surfaces','bg-forest-raised text-cream'],['rule','Borders','bg-rule text-ink'],['cream','Main text','bg-cream text-ink'],['cream-muted','Secondary text','bg-cream-muted text-ink'],['saffron','Accent and focus','bg-saffron text-ink'],['saffron-soft','Money and highlights','bg-saffron-soft text-ink'],['emerald','Correct state','bg-emerald text-ink'],['terracotta','Wrong and danger','bg-terracotta text-ink']] as const;
  return <main className="mx-auto max-w-7xl space-y-12 px-4 py-8 text-cream sm:px-6">
    <header><h1 className="font-display text-3xl">Stage style guide</h1><p className="mt-2 text-cream-muted">Token values live in globals.css.</p></header>
    <section><h2 className="mb-4 font-display text-2xl">Colour tokens</h2><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">{tokens.map(([token,use,swatch])=><div key={token} className={`border border-rule p-3 ${swatch}`}><strong>{token}</strong><p>{use}</p></div>)}</div><h3 className="mt-4 font-semibold">Legacy aliases</h3><p>slab → forest · slab-raised → forest-raised · bone → cream · bone-muted → cream-muted · ember → saffron · jade → emerald · rose → terracotta · brass → saffron-soft</p></section>
    <section><h2 className="mb-4 font-display text-2xl">Type scale</h2><div className="grid gap-4 md:grid-cols-3">{[['Mobile','text-[18px]'],['Desktop','text-[22px]'],['Presenter','text-4xl']].map(([label,size])=><div key={label} className="border border-rule p-4"><h3>{label}</h3><p className={size}>Question text · Answer text · 123,456</p></div>)}</div></section>
    <section><h2 className="mb-4 font-display text-2xl">AnswerSlab</h2><div className="grid gap-6 lg:grid-cols-2"><div className="w-[360px] max-w-full border border-rule p-3">{renderSlabs()}</div><div className="border border-rule p-3">{renderSlabs(true)}</div></div></section>
    <section><h2 className="mb-4 font-display text-2xl">QuestionBar</h2><div className="space-y-3">{['A single line sample question','A two line question about an idea\nthat changed the world','A three line question showing how longer copy stays readable\nwhile preserving a calm stage\nfor every contestant'].map(text=><QuestionBar key={text} text={text} subject="Literature"/>)}</div></section>
    <section><h2 className="mb-4 font-display text-2xl">CountdownRing</h2><div className="flex gap-4">{[30,12,5,0].map(n=><div key={n}><CountdownRing secondsLeft={n} totalSeconds={30} urgent={n===5}/><p className="text-center">{n}{n===5?' urgent':''}</p></div>)}</div></section>
    <section><h2 className="mb-4 font-display text-2xl">LadderRows</h2><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">{[1,5,6,10,15].map(position=><div key={position} className="max-h-72 overflow-auto border border-rule p-2"><h3>Current row {position}</h3><LadderRows rows={ladder(position)}/></div>)}</div></section>
    <section><h2 className="mb-4 font-display text-2xl">LifelineButton</h2>{(['available','used','disabled','pending'] as const).map(mode=><div key={mode} className="mb-3"><h3 className="mb-2 capitalize">{mode}</h3>{renderLifelines(mode)}</div>)}</section>
    <section><h2 className="mb-4 font-display text-2xl">AudiencePoll</h2><div className="grid gap-4 sm:grid-cols-2"><AudiencePoll bars={[...normalPoll]} notEnoughVotes={false}/><AudiencePoll bars={[...zeroPoll]} notEnoughVotes={false}/><AudiencePoll bars={[...oneHundredPoll]} notEnoughVotes={false}/><AudiencePoll bars={[]} notEnoughVotes/></div></section>
    <section><h2 className="mb-4 font-display text-2xl">PatternBand</h2>{(['chevron','stripes','dots'] as const).map(variant=><div key={variant}><h3>{variant}</h3><PatternBand variant={variant}/></div>)}</section>
    <section><h2 className="mb-4 font-display text-2xl">Emblem</h2><div className="flex items-end gap-4"><Emblem size="sm"/><Emblem size="md"/><Emblem size="lg"/></div></section>
    <section><h2 className="mb-4 font-display text-2xl">GiantBackdrop</h2><div className="relative h-72 w-[360px] max-w-full overflow-hidden border border-rule"><GiantBackdrop contained/></div></section>
    <section><h2 className="mb-4 font-display text-2xl">Quiz screen preview</h2><div className="grid gap-6 xl:grid-cols-2">{renderPreview(false)}{renderPreview(true)}</div></section>
  </main>;
}
