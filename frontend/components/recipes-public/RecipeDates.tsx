import { formatRecipeDate } from "./recipe-jsonld";

/** Visible published/updated dates (PP-254). Mirrors datePublished/dateModified in the JSON-LD. */
export function RecipeDates({ published, updated, className = "" }: { published: string; updated: string; className?: string }) {
  return (
    <p className={`text-sm text-slate-500 ${className}`} data-testid="recipe-dates">
      Published <time dateTime={published}>{formatRecipeDate(published)}</time>
      <span aria-hidden="true"> · </span>
      Updated <time dateTime={updated}>{formatRecipeDate(updated)}</time>
    </p>
  );
}
