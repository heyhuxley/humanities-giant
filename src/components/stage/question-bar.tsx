// DESIGN.md section 5: QuestionBar stage display.
type Props = Readonly<{
  text: string;
  subject?: string;
  badge?: string;
}>;

export function QuestionBar({ text, subject, badge }: Props) {
  return (
    <div
      data-ui="question-bar"
      className="stepped-question relative mx-auto w-full border-[3px] border-rule bg-forest px-5 py-4 text-center sm:px-7 sm:py-5"
    >
      {subject ? (
        <div className="mb-2 text-[11px] font-bold uppercase tracking-[0.14em] text-cream-muted sm:text-[12px] xl:text-[16px]">
          {subject}
        </div>
      ) : null}
      {badge ? (
        <div
          data-stage="numeral"
          className="mb-2 text-[11px] font-bold uppercase tracking-[0.14em] text-saffron sm:text-[12px] xl:text-[16px]"
        >
          {badge}
        </div>
      ) : null}
      <div
        data-stage="question"
        className="mx-auto max-w-[68ch] font-body text-[18px] font-semibold leading-[1.35] text-cream sm:text-[22px] xl:text-[36px]"
      >
        {text}
      </div>
    </div>
  );
}
