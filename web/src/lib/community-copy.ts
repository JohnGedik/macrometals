import type { Locale } from "@/lib/i18n";

export const communityCopy: Partial<Record<Locale, any>> & { en: any; tr: any } = {
  en: {
    library: "My Library", myArticles: "My articles", drafts: "Drafts", published: "Published",
    savedArticles: "Saved articles", noDrafts: "You have no drafts yet.", noPublished: "You have not published any articles yet.",
    noSaved: "You have not saved any articles yet.", edit: "Edit", view: "View", save: "Save article",
    saved: "Saved", removeSaved: "Remove from saved", unavailableSaved: "This saved article is no longer available.",
    discussions: "Discussions", topicFeeds: "Topic feeds", allTopics: "All topics", topic: "Topic",
    gold: "Gold", silver: "Silver", copper: "Copper", oil: "Oil", macro: "Macro",
    newDiscussion: "Start a discussion", title: "Title", content: "Your question or observation",
    post: "Post discussion", latest: "New", top: "Popular", discussed: "Most discussed", sort: "Sort",
    apply: "Apply", noDiscussions: "No discussions yet.", replies: "Replies", reply: "Reply",
    replyPlaceholder: "Add a considered reply", replyLimit: "Replies can be nested up to three levels.",
    upvote: "Upvote", downvote: "Downvote", report: "Report", reportReason: "Why are you reporting this?",
    reportHint: "Reports are reviewed privately by the site team.", submitReport: "Submit report",
    reported: "Report submitted.", failed: "Something went wrong. Please try again.",
    invalid: "Check the required fields and their length.", signIn: "Sign in to participate.",
    topicsIntro: "Explore articles and conversations by topic.", articles: "Articles", noArticles: "No articles in this topic yet.",
    discussionPosted: "Discussion posted.", replyPosted: "Reply posted.", login: "Sign in",
    feedLimit: "Showing up to 100 discussions and the latest available articles.",
  },
  tr: {
    library: "Kitaplığım", myArticles: "Makalelerim", drafts: "Taslaklar", published: "Yayımlananlar",
    savedArticles: "Kaydedilen makaleler", noDrafts: "Henüz taslağınız yok.", noPublished: "Henüz makale yayımlamadınız.",
    noSaved: "Henüz makale kaydetmediniz.", edit: "Düzenle", view: "Görüntüle", save: "Makaleyi kaydet",
    saved: "Kaydedildi", removeSaved: "Kaydedilenlerden çıkar", unavailableSaved: "Bu kaydedilen makale artık mevcut değil.",
    discussions: "Tartışmalar", topicFeeds: "Konu akışları", allTopics: "Tüm konular", topic: "Konu",
    gold: "Altın", silver: "Gümüş", copper: "Bakır", oil: "Petrol", macro: "Makro",
    newDiscussion: "Tartışma başlat", title: "Başlık", content: "Sorunuz veya gözleminiz",
    post: "Tartışmayı yayımla", latest: "Yeni", top: "Popüler", discussed: "En çok tartışılan", sort: "Sırala",
    apply: "Uygula", noDiscussions: "Henüz tartışma yok.", replies: "Yanıtlar", reply: "Yanıtla",
    replyPlaceholder: "Düşünceli bir yanıt yazın", replyLimit: "Yanıtlar en fazla üç seviye iç içe olabilir.",
    upvote: "Olumlu oy", downvote: "Olumsuz oy", report: "Bildir", reportReason: "Bunu neden bildiriyorsunuz?",
    reportHint: "Bildirimler site ekibi tarafından gizli olarak incelenir.", submitReport: "Bildirimi gönder",
    reported: "Bildirim gönderildi.", failed: "Bir sorun oluştu. Lütfen tekrar deneyin.",
    invalid: "Gerekli alanları ve uzunluklarını kontrol edin.", signIn: "Katılmak için giriş yapın.",
    topicsIntro: "Makaleleri ve tartışmaları konuya göre keşfedin.", articles: "Makaleler", noArticles: "Bu konuda henüz makale yok.",
    discussionPosted: "Tartışma yayımlandı.", replyPosted: "Yanıt yayımlandı.", login: "Giriş yap",
    feedLimit: "En fazla 100 tartışma ve mevcut en yeni makaleler gösteriliyor.",
  },
} as const;

Object.assign(communityCopy, { es: communityCopy.en });
