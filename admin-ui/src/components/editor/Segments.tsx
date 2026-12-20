import type { Segment } from "../../i18n/messages";

/**
 * Renders a sentence made of plain text and direction-fixed runs. A run is isolated with <bdi>,
 * so Hebrew letters inside an English sentence (or 0/1/@ inside a Hebrew one) keep their own
 * order and do not drag the punctuation around them.
 */
export function Segments({ parts }: { parts: Segment[] }) {
  return (
    <>
      {parts.map((part, index) =>
        typeof part === "string" ? (
          part
        ) : "ltr" in part ? (
          <bdi key={index} dir="ltr">
            {part.ltr}
          </bdi>
        ) : (
          <bdi key={index} dir="rtl">
            {part.rtl}
          </bdi>
        ),
      )}
    </>
  );
}
