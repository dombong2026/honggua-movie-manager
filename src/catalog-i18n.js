'use strict';
(()=>{
const pairs={
 officialTitle:['Hongguo website','គេហទំព័រ Hongguo'],
 officialDescription:['Browse the provider’s official site (its own language). Use your connected catalog for authorized episode downloads.','រុករកគេហទំព័រផ្លូវការរបស់អ្នកផ្គត់ផ្គង់ (តាមភាសារបស់គេហទំព័រ)។ ប្រើកាតាឡុកដែលបានភ្ជាប់ដើម្បីទាញយកភាគដែលមានការអនុញ្ញាត។'],
 officialBrowse:['Browse official website','រុករកគេហទំព័រផ្លូវការ'],
 officialRanking:['Open official rankings','បើកចំណាត់ថ្នាក់ផ្លូវការ'],
 officialNew:['Open official new releases','បើកបញ្ជីរឿងថ្មីផ្លូវការ'],
 officialExternal:['Open in browser','បើកក្នុងកម្មវិធីរុករក'],
 OFFICIAL_SITE_UNAVAILABLE:['The official site could not be opened here. Try Open in browser.','មិនអាចបើកគេហទំព័រផ្លូវការនៅទីនេះបានទេ។ សូមសាកល្បងបើកក្នុងកម្មវិធីរុករក។'],
 OFFICIAL_SITE_BUSY:['The official site is still loading.','គេហទំព័រផ្លូវការកំពុងផ្ទុក។'],
 browse:['Browse','រុករក'],browseDesc:['Discover movies and series from your authorized catalog.','ស្វែងរកភាពយន្ត និងរឿងភាគពីកាតាឡុកដែលមានការអនុញ្ញាត។'],
 ranking:['Ranking','ចំណាត់ថ្នាក់'],rankingDesc:['Explore the ranking supplied by your catalog provider.','មើលចំណាត់ថ្នាក់ដែលផ្តល់ដោយអ្នកផ្គត់ផ្គង់កាតាឡុក។'],
 newReleases:['New releases','រឿងចេញថ្មី'],newReleasesDesc:['Find recently released movies and series.','ស្វែងរកភាពយន្ត និងរឿងភាគដែលទើបចេញផ្សាយ។'],
 catalogSource:['Catalog source','ប្រភពកាតាឡុក'],catalogConnect:['Connect catalog','ភ្ជាប់កាតាឡុក'],catalogChange:['Change source','ប្ដូរប្រភព'],catalogRefresh:['Refresh catalog','ធ្វើបច្ចុប្បន្នភាពកាតាឡុក'],catalogDisconnect:['Disconnect','ផ្ដាច់ការភ្ជាប់'],
 catalogUnconfigured:['No catalog connected','មិនទាន់បានភ្ជាប់កាតាឡុក'],catalogSetup:['Enter an official or licensed HTTPS JSON catalog feed. Titles will appear automatically after the feed is connected.','បញ្ចូលតំណ HTTPS នៃកាតាឡុក JSON ផ្លូវការ ឬដែលមានអាជ្ញាបណ្ណ។ រឿងនឹងបង្ហាញដោយស្វ័យប្រវត្តិបន្ទាប់ពីភ្ជាប់។'],
 catalogSourceUrl:['Provider feed URL','តំណប្រភពរបស់អ្នកផ្គត់ផ្គង់'],catalogPermission:['I have permission to display this catalog and download its permitted episodes.','ខ្ញុំមានសិទ្ធិបង្ហាញកាតាឡុកនេះ និងទាញយកភាគដែលមានការអនុញ្ញាត។'],
 catalogDisconnectConfirm:['Disconnect this catalog? Your local media will remain intact.','ផ្ដាច់កាតាឡុកនេះឬ? ឯកសារមេឌៀក្នុងកុំព្យូទ័រនឹងនៅដដែល។'],
 catalogSearch:['Search titles, genres or series IDs','ស្វែងរកចំណងជើង ប្រភេទ ឬលេខសម្គាល់រឿង'],catalogAllKinds:['All formats','គ្រប់ទម្រង់'],catalogAllGenres:['All genres','គ្រប់ប្រភេទ'],
 catalogMovie:['Movie','ភាពយន្ត'],catalogDrama:['Drama','រឿងភាគខ្លី'],catalogSeries:['Series','រឿងភាគ'],catalogAnimation:['Animation','រឿងគំនូរជីវចល'],
 catalogEpisodes:['Episodes','ភាគ'],catalogMatches:['Titles','រឿង'],catalogDownloaded:['Downloaded','បានទាញយក'],catalogPage:['Page','ទំព័រ'],catalogLastSync:['Last synchronized','ធ្វើសមកាលកម្មចុងក្រោយ'],catalogOffline:['Could not refresh the catalog. Previously loaded titles may be outdated; downloads are paused until verification succeeds.','មិនអាចធ្វើបច្ចុប្បន្នភាពកាតាឡុកបានទេ។ រឿងដែលបានផ្ទុកពីមុនអាចហួសសម័យ។ ការទាញយកត្រូវផ្អាករហូតដល់ផ្ទៀងផ្ទាត់បានជោគជ័យ។'],
 catalogEmpty:['No titles match these filters.','មិនមានរឿងត្រូវនឹងតម្រងទាំងនេះទេ។'],catalogNoRanking:['The provider has not supplied matching ranking data.','អ្នកផ្គត់ផ្គង់មិនទាន់ផ្ដល់ទិន្នន័យចំណាត់ថ្នាក់ដែលត្រូវគ្នាទេ។'],
 catalogAll:['Select all available','ជ្រើសភាគដែលអាចទាញយកបានទាំងអស់'],catalogClear:['Clear selection','សម្អាតជម្រើស'],catalogDownload:['Download selected','ទាញយកភាគដែលបានជ្រើស'],catalogDownloadAll:['Download all available','ទាញយកភាគដែលអាចទាញយកបានទាំងអស់'],catalogUnavailable:['Not available for download','មិនអាចទាញយកបាន'],catalogRelease:['Release date','កាលបរិច្ឆេទចេញផ្សាយ'],catalogDays:['days','ថ្ងៃ'],catalogDetails:['View episodes','មើលភាគ'],catalogQueue:['Add permitted episodes to your download queue?','បញ្ចូលភាគដែលមានសិទ្ធិទៅក្នុងជួរទាញយកឬ?'],
 catalogBack:['Back to catalog','ត្រឡប់ទៅកាតាឡុក'],catalogReady:['Available','អាចទាញយកបាន'],catalogGoLibrary:['Open library','បើកបណ្ណាល័យ'],
 CATALOG_INVALID_URL:['Enter a public HTTPS JSON feed URL without credentials or query parameters.','បញ្ចូលតំណ HTTPS នៃកាតាឡុក JSON សាធារណៈដោយគ្មានព័ត៌មានសម្គាល់អត្តសញ្ញាណ ឬប៉ារ៉ាម៉ែត្រ។'],
 CATALOG_INVALID:['The provider returned an unsupported catalog format.','អ្នកផ្គត់ផ្គង់បានផ្ដល់ទម្រង់កាតាឡុកដែលមិនគាំទ្រ។'],
 CATALOG_NETWORK:['The catalog provider is unavailable. Refresh and try again.','អ្នកផ្គត់ផ្គង់កាតាឡុកមិនអាចចូលប្រើបានទេ។ សូមធ្វើបច្ចុប្បន្នភាព រួចព្យាយាមម្ដងទៀត។'],
 CATALOG_NOT_FOUND:['The title is no longer in the catalog.','រកមិនឃើញរឿងនេះក្នុងកាតាឡុកទៀតទេ។'],
 CATALOG_NOT_ALLOWED:['This episode or catalog is not authorized for downloads.','ភាគ ឬកាតាឡុកនេះមិនមានសិទ្ធិទាញយកទេ។'],
 CATALOG_ALREADY_ADDED:['The selected episodes are already downloaded or in the queue.','ភាគដែលបានជ្រើសបានទាញយករួច ឬកំពុងស្ថិតក្នុងជួរទាញយក។']
};
const dictionary=typeof module!=='undefined'?require('./media-i18n.js'):window.messages;
for(const [key,[en,km]] of Object.entries(pairs)){dictionary.en[key]=en;dictionary.km[key]=km}
if(typeof module!=='undefined')module.exports=dictionary;
})();
