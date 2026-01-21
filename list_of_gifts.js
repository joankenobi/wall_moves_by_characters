import { TikTokLiveConnection } from 'tiktok-live-connector';

const connection = new TikTokLiveConnection('@username');

connection.fetchAvailableGifts().then((giftList) => {
    console.log(giftList);
    giftList.forEach(gift => {
        if (gift.name === 'GG') {
            console.log(`id: ${gift.id}, name: ${gift.name}, cost: ${gift.diamond_count}`)
        }
    });
}).catch(err => {
    console.error(err);
})