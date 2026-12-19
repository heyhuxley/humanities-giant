import type { Metadata } from 'next';
import { requireHost } from '../../../lib/auth/require-host';
import { buildLadderRows, formatNaira } from '../../../lib/sessions/ladder-view';
import { AnswerSlab } from '../../../components/stage/answer-slab';
import { AudiencePoll } from '../../../components/stage/audience-poll';
import { CountdownRing } from '../../../components/stage/countdown-ring';
import { Emblem } from '../../../components/stage/emblem';
import { GiantBackdrop } from '../../../components/stage/giant-backdrop';
import { LadderRows } from '../../../components/stage/ladder-rows';
import { LifelineButton } from '../../../components/stage/lifeline-button';
import { PatternBand } from '../../../components/stage/pattern-band';
import { QuestionBar } from '../../../components/stage/question-bar';
import {
  audienceHundred,
  audienceNormal,
  audienceZeros,
  lifelineKinds,
  questionFixture,
  sixSlabStates,
  tokenSwatches,
} from './fixtures';

export const metadata: Metadata = {
  title: 'Host style guide',
  robots: {
    index: false,
    follow: false,
  },
};

function SlabGrid({ wide = false }: Readonly<{ wide?: boolean }>) {
  return (
    <div className={wide ? 'grid gap-3 md:grid-cols-2' : 'grid grid-cols-1 gap-3'}>
      {sixSlabStates.map((slab) => (
        <AnswerSlab
          key={`${slab.letter}-${slab.state}`}
          letter={slab.letter}
          text={slab.text}
          state={slab.state}
        />
      ))}
    </div>
  );
}

function QuizPreview({ wide = false }: Readonly<{ wide?: boolean }>) {
  const ladderRows = buildLadderRows({
    position: 6,
    status: 'question_active',
    lastResult: null,
  }).map((row) => ({
    position: row.position,
    amountText: formatNaira(row.amount),
    isMilestone: row.isMilestone,
    state: row.state,
  }));

  return (
    <div className={`relative overflow-hidden border border-rule bg-ink ${wide ? 'min-h-[620px]' : 'min-h-[760px]'}`}>
      <GiantBackdrop contained>
        <div className="absolute inset-0" />
      </GiantBackdrop>
      <div className={`relative z-10 grid gap-4 p-3 sm:p-5 ${wide ? 'lg:grid-cols-[240px_minmax(0,1fr)_220px]' : 'grid-cols-1'}`}>
        <header className="flex items-center justify-between rounded-sm border border-rule bg-forest px-3 py-2">
          <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-cream-muted sm:text-[12px]">
            Literature
          </span>
          <CountdownRing secondsLeft={12} totalSeconds={30} urgent={false} />
          <span data-stage="amount" className="font-display text-[14px] font-bold tabular-nums text-saffron-soft sm:text-[15px] xl:text-[22px]">
            ₦40,000
          </span>
        </header>
        {wide ? <LadderRows rows={ladderRows} /> : null}
        <main className="grid gap-3">
          <QuestionBar
            text={questionFixture.text}
            subject={questionFixture.subject}
            badge={questionFixture.badge}
          />
          <div className="grid gap-3 md:grid-cols-2">
            {questionFixture.options.map((option, index) => (
              <AnswerSlab
                key={option}
                letter={(['A', 'B', 'C', 'D'] as const)[index]}
                text={option}
                state={index === 1 ? 'selected' : 'neutral'}
              />
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {lifelineKinds.map((lifeline) => (
              <LifelineButton
                key={lifeline.kind}
                kind={lifeline.kind}
                label={lifeline.label}
                used={false}
              />
            ))}
          </div>
          <AudiencePoll bars={[...audienceNormal]} notEnoughVotes={false} />
        </main>
        {!wide ? <LadderRows rows={ladderRows} /> : null}
      </div>
    </div>
  );
}

const tokenClassNames = {
  ink: 'bg-ink',
  forest: 'bg-forest',
  'forest-raised': 'bg-forest-raised',
  rule: 'bg-rule',
  cream: 'bg-cream',
  'cream-muted': 'bg-cream-muted',
  saffron: 'bg-saffron',
  'saffron-soft': 'bg-saffron-soft',
  emerald: 'bg-emerald',
  terracotta: 'bg-terracotta',
} as const;

export default async function StyleGuidePage() {
  await requireHost();

  const ladderPositions = [1, 5, 6, 10, 15];

  return (
    <main id="main" className="mx-auto w-full max-w-[1200px] space-y-12 px-4 py-8 sm:px-6 sm:py-12">
      <header className="border-b border-rule pb-6">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-saffron sm:text-[12px]">Host style guide</p>
        <h1 className="mt-2 font-display text-[20px] font-bold text-cream sm:text-[24px] xl:text-[36px]">
          Ankara Stage design system
        </h1>
      </header>

      <section className="space-y-5">
        <h2 className="font-display text-[20px] font-bold sm:text-[24px] xl:text-[36px]">Colour tokens</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {tokenSwatches.map((token) => (
            <div key={token.name} className="flex items-center gap-3 border border-rule bg-forest p-3">
              <div data-token={token.name} className={`h-14 w-14 shrink-0 border border-rule ${tokenClassNames[token.name]}`} />
              <div>
                <div className="font-display font-bold text-cream">{token.name}</div>
                <div className="text-[15px] text-cream-muted">{token.hex}</div>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-5">
        <h2 className="font-display text-[20px] font-bold sm:text-[24px] xl:text-[36px]">Type scale</h2>
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="space-y-3 border border-rule bg-forest p-4">
            <h3 className="text-[15px] font-bold text-saffron">Mobile</h3>
            <p className="text-[18px] font-semibold">Question 18px</p>
            <p className="text-[15px]">Answer and body 15px</p>
            <p className="font-display text-[26px] font-bold">Countdown 26px</p>
          </div>
          <div className="space-y-3 border border-rule bg-forest p-4">
            <h3 className="text-[15px] font-bold text-saffron">Desktop</h3>
            <p className="text-[22px] font-semibold">Question 22px</p>
            <p className="text-[17px]">Answer 17px</p>
            <p className="font-display text-[32px] font-bold">Countdown 32px</p>
          </div>
          <div className="space-y-3 border border-rule bg-forest p-4">
            <h3 className="text-[15px] font-bold text-saffron">Presenter</h3>
            <p className="text-[36px] font-semibold">Question 36px</p>
            <p className="text-[26px]">Answer 26px</p>
            <p className="font-display text-[56px] font-bold">Countdown 56px</p>
          </div>
        </div>
      </section>

      <section className="space-y-5">
        <h2 className="font-display text-[20px] font-bold sm:text-[24px] xl:text-[36px]">AnswerSlab</h2>
        <div className="w-[360px] max-w-full border border-rule p-3">
          <SlabGrid />
        </div>
        <div className="border border-rule p-3">
          <SlabGrid wide />
        </div>
      </section>

      <section className="space-y-5">
        <h2 className="font-display text-[20px] font-bold sm:text-[24px] xl:text-[36px]">QuestionBar</h2>
        <div className="space-y-4">
          <QuestionBar text="Short question." subject="English" badge="Q1 of 15" />
          <QuestionBar text="Which of these words did Shakespeare coin? The answer appears in a two line question bar." subject="Literature" badge="Q6 of 15" />
          <QuestionBar text="This is a deliberately longer example that demonstrates the third line of the QuestionBar while keeping the words clear and centred for the host to review." />
        </div>
      </section>

      <section className="space-y-5">
        <h2 className="font-display text-[20px] font-bold sm:text-[24px] xl:text-[36px]">CountdownRing</h2>
        <div className="flex flex-wrap items-end gap-6">
          <CountdownRing secondsLeft={30} totalSeconds={30} urgent={false} />
          <CountdownRing secondsLeft={12} totalSeconds={30} urgent={false} />
          <CountdownRing secondsLeft={5} totalSeconds={30} urgent />
          <CountdownRing secondsLeft={0} totalSeconds={30} urgent />
        </div>
      </section>

      <section className="space-y-5">
        <h2 className="font-display text-[20px] font-bold sm:text-[24px] xl:text-[36px]">LadderRows</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {ladderPositions.map((position) => {
            const rows = buildLadderRows({
              position,
              status: 'question_active',
              lastResult: null,
            }).map((row) => ({
              position: row.position,
              amountText: formatNaira(row.amount),
              isMilestone: row.isMilestone,
              state: row.state,
            }));
            return (
              <div key={position} className="border border-rule bg-forest p-3">
                <h3 className="mb-2 text-[15px] font-bold text-cream-muted">Current row {position}</h3>
                <LadderRows rows={rows} />
              </div>
            );
          })}
        </div>
      </section>

      <section className="space-y-5">
        <h2 className="font-display text-[20px] font-bold sm:text-[24px] xl:text-[36px]">LifelineButton</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {lifelineKinds.map((lifeline) => (
            <div key={lifeline.kind} className="space-y-2 border border-rule bg-forest p-3">
              <h3 className="text-[15px] font-bold text-cream">{lifeline.label}</h3>
              <LifelineButton kind={lifeline.kind} label={lifeline.label} used={false} />
              <LifelineButton kind={lifeline.kind} label={lifeline.label} used />
              <LifelineButton kind={lifeline.kind} label={lifeline.label} used={false} disabled />
              <LifelineButton kind={lifeline.kind} label={lifeline.label} used={false} pending />
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-5">
        <h2 className="font-display text-[20px] font-bold sm:text-[24px] xl:text-[36px]">AudiencePoll</h2>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <AudiencePoll bars={[...audienceNormal]} notEnoughVotes={false} />
          <AudiencePoll bars={[...audienceZeros]} notEnoughVotes={false} />
          <AudiencePoll bars={[...audienceHundred]} notEnoughVotes={false} />
          <AudiencePoll bars={null} notEnoughVotes />
        </div>
      </section>

      <section className="space-y-5">
        <h2 className="font-display text-[20px] font-bold sm:text-[24px] xl:text-[36px]">PatternBand</h2>
        <div className="space-y-3 border border-rule bg-forest p-3">
          <PatternBand variant="chevron" />
          <PatternBand variant="stripes" />
          <PatternBand variant="dots" />
        </div>
      </section>

      <section className="space-y-5">
        <h2 className="font-display text-[20px] font-bold sm:text-[24px] xl:text-[36px]">Emblem</h2>
        <div className="flex flex-wrap items-end gap-8 border border-rule bg-forest p-6">
          <Emblem size="sm" />
          <Emblem size="md" />
          <Emblem size="lg" />
        </div>
      </section>

      <section className="space-y-5">
        <h2 className="font-display text-[20px] font-bold sm:text-[24px] xl:text-[36px]">GiantBackdrop</h2>
        <div className="relative h-[360px] w-[360px] max-w-full overflow-hidden border border-rule">
          <GiantBackdrop contained>
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="relative border border-rule bg-forest px-5 py-4 text-center text-cream">Contained preview</div>
            </div>
          </GiantBackdrop>
        </div>
      </section>

      <section className="space-y-5">
        <h2 className="font-display text-[20px] font-bold sm:text-[24px] xl:text-[36px]">Quiz screen preview</h2>
        <div className="grid gap-6 xl:grid-cols-[360px_1fr]">
          <div>
            <h3 className="mb-2 text-[15px] font-bold text-cream-muted">360px</h3>
            <div className="w-[360px] max-w-full">
              <QuizPreview />
            </div>
          </div>
          <div>
            <h3 className="mb-2 text-[15px] font-bold text-cream-muted">Wide</h3>
            <QuizPreview wide />
          </div>
        </div>
      </section>
    </main>
  );
}
