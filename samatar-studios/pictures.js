/* Samatar Studios · the picture list.
   One line per picture. This is the only file to touch when pictures change.

   P('Name', 'camera file', 'photo address')         a portrait
   B('Shoot name', [ ['camera file', 'photo address'], … ])   a brand shoot
   T('camera file', 'photo address')                 a travel picture

   The photo address is a file in the photos folder (photos/portraits/polo-g.jpg)
   or any full https address. Leave it empty and the frame shows a name card
   until a photo is hung.
   Optional last argument: the shape as width / height (default 2 / 3, upright). */

(function () {
  var rooms = { portraits: [], brands: [], travel: [] };
  function P(title, file, src, ratio) { rooms.portraits.push({ title: title, file: file, src: src || '', ratio: ratio || 2 / 3 }); }
  function B(shoot, list) {
    rooms.brands.push({ title: shoot, pictures: list.map(function (p) { return { file: p[0], src: p[1] || '', ratio: p[2] || 2 / 3 }; }) });
  }
  function T(file, src, ratio) {
    /* a lighter copy for phones sits beside each travel photo: t01.jpg and t01-s.jpg */
    var small = /^photos\/travel\/t\d\d\.jpg$/.test(src || '') ? src.replace('.jpg', '-s.jpg') : '';
    rooms.travel.push({ title: '', file: file, src: src || '', small: small, ratio: ratio || 2 / 3 });
  }

  /* ───────────── portraits (left room) ───────────── */
  P('Lil Uzi Vert', 'UZI CLEAN-min');
  P('Aminé', 'Aminé-min');
  P('Jhorrmountain', 'DSC03684');
  P('Central Cee', 'DSC01986-Enhanced-SR-min-2');
  P('roselilah', 'DSC05690');
  P('Westside Gunn', 'Westside Gunn-min');
  P('Bokoesam', 'DSC05347');
  P('Polo G', 'DSC01971');
  P('Burna Boy', 'DSC07753 rework');
  P('Naaz', 'DSC04497-min');
  P('MHD', 'DSC04675-min');
  P('OCS', 'DSC01542');
  P('Freeze Corleone', 'Freeze Corleone');
  P('Ronnie Flex', 'DSC01751-min');
  P('Dopebwoy', 'DSC03077');
  P('Rick Ross', 'Rick Ross');
  P('DYSTINCT', 'DSC04983');
  P('Adje', 'DSC04769');
  P('Roets', 'DSC09957');
  P('Hef', 'DSC01758-min');

  /* ───────────── brands (middle room) ───────────── */
  B('RING MAGAZINE', [['DSC03532'], ['DSC03375'], ['DSC03601'], ['DSC03629-min'], ['DSC03506'], ['DSC03349']]);
  B('PUMA', [['DSC08997-min'], ['DSC09030'], ['DSC08848'], ['DSC08800'], ['DSC09064'], ['DSC09136']]);
  B('ZIGGO SPORT: KICK ‘T MET', [['DSC00773-min'], ['DSC00223-min', '', 3 / 2], ['DSC07717-min'], ['DSC00518-min', '', 3 / 2], ['DSC00395-min'], ['DSC07710-min']]);
  B('COMPLEX NL x REEBOK', [['DSC07515-min'], ['DSC05327-min'], ['DSC05922-min'], ['DSC07295-min'], ['DSC05377-min'], ['DSC06407-min']]);
  B('ISAK DOUAH', [['DSC04469'], ['DSC04900'], ['DSC04997'], ['DSC05106'], ['DSC04699'], ['DSC05183']]);
  B('DAN3', [['DSC06950'], ['DSC05521-min'], ['DSC06859-min'], ['DSC05448-min'], ['DSC07081-min'], ['DSC07256-min']]);

  /* ───────────── travel (right room) ───────────── */
  T('DSC00648-min', 'photos/travel/t01.jpg');
  T('6AE60700-9206-49C8-8022-1C863CB01DA7', 'photos/travel/t02.jpg', 9 / 16);
  T('599479A2-718B-4EC7-997A-EB60F7249CBA', 'photos/travel/t03.jpg', 9 / 16);
  T('DSC03876', 'photos/travel/t04.jpg');
  T('DSC01439-min', 'photos/travel/t05.jpg');
  T('DSC04236', 'photos/travel/t06.jpg');
  T('DSC04119', 'photos/travel/t07.jpg');
  T('DSC04313', 'photos/travel/t08.jpg');
  T('1.AQYX8667', 'photos/travel/t09.jpg', 3 / 4);
  T('DSC01601-min', 'photos/travel/t10.jpg');
  T('1.JDDJ8748', 'photos/travel/t11.jpg', 3 / 4);
  T('DSC01347', 'photos/travel/t12.jpg');
  T('DSC08863-2', 'photos/travel/t13.jpg');
  T('DSC02441', 'photos/travel/t14.jpg');
  T('DSC03029', 'photos/travel/t15.jpg');
  T('DSC01043-min', 'photos/travel/t16.jpg');
  T('DSC03261', 'photos/travel/t17.jpg');
  T('DSC09034', 'photos/travel/t18.jpg');
  T('WhatsApp Image 2020-07-23 at 23.07.28', 'photos/travel/t19.jpg');
  T('DSC02382', 'photos/travel/t20.jpg');

  window.SAMATAR = {
    studio: {
      name: 'Samatar Studios',
      email: 'info@samatarstudios.com',
      instagram: 'n.samatar',
      site: 'https://www.samatarstudios.com'
    },
    rooms: rooms
  };
})();
