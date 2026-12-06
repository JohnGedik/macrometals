See the repository [README](../README.md) for local setup, Supabase configuration, and migration instructions.

Community articles can include an optional Turkish version. Individual Turkish fields may be empty and will display empty; if all Turkish fields are empty, readers see the English version.
The Supabase database must have the [article translations migration](supabase/migrations/20261118220000_article_translations.sql) and the [optional translation fields migration](supabase/migrations/20261120210000_optional_translation_fields.sql) applied, in order, before deploying this editor.

The homepage combines each commodity's latest available futures price and change versus the previous session close with its macro score. Quote observation and score calculation times are shown separately in UTC; quotes may be delayed and unavailable values are shown explicitly. Prices and changes use the existing market-series retrieval, while scores use the existing 15-minute model cache. The market comparison defaults to five years with Gold and the S&P 500 selected. Readers can choose 10, 5, or 1 year, 6 months, or 1 month; each period is indexed to 100 at its first shared observation. Yahoo Finance access remains subject to the source-rights gate.

Each commodity dashboard's Score Drivers section lists top positive and negative contributions and links excluded inputs to their indicator data health. Contributions remain withheld when the score is withheld; scores are not price forecasts.

Commodity dashboards show selected upcoming CFTC Commitments of Traders dates, plus the EIA Short-Term Energy Outlook for oil. Dates come from the agencies' published schedules, are subject to change, and do not confirm publication. Latest model observations are separate from release dates and retain their source and health status. The calendar reuses the existing commodity-model snapshot; schedule pages are fetched without persistent caching or archival, with concurrent requests deduplicated.

For monthly WGC workbook downloads and refresh steps, see [WGC Data Refresh](WGC_DATA_REFRESH.md).
