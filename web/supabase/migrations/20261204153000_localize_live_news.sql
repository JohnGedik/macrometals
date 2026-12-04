alter table public.live_news
  add column title_tr text,
  add column content_markdown_tr text,
  add constraint live_news_title_tr_length
    check (title_tr is null or char_length(btrim(title_tr)) between 1 and 140),
  add constraint live_news_content_markdown_tr_length
    check (content_markdown_tr is null or char_length(btrim(content_markdown_tr)) between 1 and 12000);
