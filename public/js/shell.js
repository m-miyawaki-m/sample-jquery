/*
 * 親ページ（ヘッダー＋左右 iframe）共通の処理
 * - ヘッダーにログインユーザー（送ったヘッダーの値）を表示
 * - 右 iframe の表示画面に合わせて、左 iframe のメニューの選択状態を更新
 */
$(function () {
  $.getJSON('/api/me').done(function (me) {
    $('#login-user-name').text(me.user || '-');
  });

  function syncMenu() {
    var menuDoc, screen;
    try {
      menuDoc = $('#menu-frame')[0].contentDocument;
      screen = $('#content-frame')[0].contentDocument.body.getAttribute('data-screen');
    } catch (e) { return; }
    if (!menuDoc || !menuDoc.body) return;
    var $links = $(menuDoc).find('a[data-screen]');
    $links.removeClass('active').removeAttr('aria-current');
    $links.filter('[data-screen="' + screen + '"]').addClass('active').attr('aria-current', 'page');
  }
  $('#content-frame, #menu-frame').on('load', syncMenu);
});

// ?screen=list のように指定されたら、右 iframe の初期画面を切り替える
(function () {
  var screen = new URLSearchParams(location.search).get('screen');
  if (screen && /^[a-z-]+$/.test(screen)) {
    $(function () { $('#content-frame').attr('src', '/screens/' + screen + '.html'); });
  }
})();
