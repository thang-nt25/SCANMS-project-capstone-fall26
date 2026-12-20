import { maskReviewProfanity as mask } from './review-profanity';
import { REVIEW_EN_PROFANITY, REVIEW_VI_ABBREVIATIONS, REVIEW_VI_ACCENTED, REVIEW_VI_PHRASES } from './review-profanity.words';

describe('product review profanity masking', () => {
  it.each([
    ['dm', 'd*'], ['DM!', 'D*!'], ['đm', 'đ*'], ['ĐCM', 'Đ**'],
    ['d.m', 'd.*'], ['d_m', 'd_*'], ['d m', 'd *'], ['d\u200bm', 'd\u200b*'],
    ['vcl', 'v**'], ['VKL', 'V**'], ['d1t m3', 'd** **'],
    ['djt me', 'd** **'], ['vailon', 'v*****'],
    ['l0z', 'l**'], ['c4c', 'c**'], ['địt mẹ', 'đ** **'],
    ['Sản phẩm dm quá, vcl!', 'Sản phẩm d* quá, v**!'],
    ['😊 DM, đóng gói rất tốt.', '😊 D*, đóng gói rất tốt.'],
    ['ｄｍ', 'ｄ*'],
    ['fuck', 'fu**'], ['FUCK!', 'FU**!'], ['f.u.c.k', 'f.u.*.*'],
    ['f@ck', 'f@**'], ['f*ck', 'f***'],
    ['sh1t', 'sh**'], ['b!tch', 'b!***'], ['a$$hole', 'a$*****'],
    ['WTF', 'WT*'], ['stfu', 'st**'], ['gtfo', 'gt**'],
    ['fuck you', 'fu** you'], ['bullshit', 'bu******'],
    ['l.ồ.n', 'l.*.*'], ['đ.ụ', 'đ.*'],
    ['😊 đụ má, motherfucker!', '😊 đ* **, mo**********!'],
  ])('masks %s without changing surrounding text', (text, expected) => {
    expect(mask(text)).toBe(expected);
  });
  it.each([
    'Các bạn mua đủ 2 lon sữa vào buổi sáng.',
    'Đeo kính khi đi lại. Có đủ tiền rồi.',
    'cac ban mua lon sua, buoi sang di lam',
    'Laptop Dell, admin hỗ trợ tốt, mã HDMI.',
    'Không hài lòng, sản phẩm kém, giao hàng chậm.',
    'Chó nhà tôi thích sản phẩm này.',
    'Bút bi, son lì, đĩa ăn, củ cải và quả ổi.',
    'Mình mua 50 cc, mùi dừa dễ chịu, cúc áo đẹp.',
    'Hạt óc chó, rau má, nước dừa và phở gà.',
    'Vợ chồng tôi dùng sản phẩm, LOL, ghi BS để hỏi bác sĩ.',
    'Dick ordered a cocktail. The classic shirt fits comfortably.',
    'Scunthorpe, assistant, assessment, glass, class, title, butterfly.',
    'Mua cắt chỉ, đi học, đeo vòng, du lịch, phò tá, dai sức.',
    '',
  ])('does not hide normal text: %s', text => expect(mask(text)).toBe(text));
  it('handles combining accents and remains idempotent', () => {
    const text = '😊 lồn DM đụ'.normalize('NFD');
    const result = mask(text);
    expect(result.normalize('NFC')).toBe('😊 l** D* đ*');
    expect(mask(result)).toBe(result);
  });
  it('masks multiple repeated and separated terms independently', () => {
    expect(mask('dm DM dcm; v.c.l; dm')).toBe('d* D* d**; v.*.*; d*');
  });
  it.each([...REVIEW_VI_ABBREVIATIONS, ...REVIEW_VI_PHRASES, ...REVIEW_VI_ACCENTED, ...REVIEW_EN_PROFANITY])('covers the curated term %s and stays idempotent', term => {
    const input = `😊 ${term} — giao hàng chậm.`;
    const output = mask(input);
    expect(output).not.toBe(input);
    expect(output.endsWith(' — giao hàng chậm.')).toBe(true);
    expect(mask(output)).toBe(output);
  });
  it.each(['dcccmmm', 'v.c.l', 'v_c_l', 'd1t m3', 'd!t m3', 'shiiit', 'fuuuck', 'f.u.c.k', 'b1tch', 'sh!t'])('handles disguised spelling %s', term => {
    expect(mask(term)).not.toBe(term);
  });
  it('keeps the original emoji, line breaks and product feedback', () => {
    expect(mask('DM!\n😊 fuck, hàng kém chất lượng.')).toBe('D*!\n😊 fu**, hàng kém chất lượng.');
  });
});
