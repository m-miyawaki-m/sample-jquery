/* 画面共通の定義とユーティリティ */
var App = {
  categories: { hardware: 'ハードウェア', software: 'ソフトウェア', service: 'サービス' },
  statuses: { received: '受付', in_progress: '対応中', done: '完了', cancelled: 'キャンセル' },

  // URL のクエリ文字列をオブジェクトにする
  query: function () {
    var result = {};
    new URLSearchParams(location.search).forEach(function (v, k) { result[k] = v; });
    return result;
  },

  // 空の値を除いてクエリ文字列を作る
  toQuery: function (obj) {
    var p = new URLSearchParams();
    $.each(obj, function (k, v) { if (v !== undefined && v !== null && v !== '') p.append(k, v); });
    var s = p.toString();
    return s ? '?' + s : '';
  },

  formatAmount: function (n) {
    return Number(n).toLocaleString('ja-JP') + ' 円';
  },

  // select に選択肢を入れる（先頭に「すべて」などの空選択肢を付けられる）
  fillSelect: function ($select, map, emptyLabel) {
    if (emptyLabel !== undefined) $select.append($('<option>').val('').text(emptyLabel));
    $.each(map, function (value, label) { $select.append($('<option>').val(value).text(label)); });
  },

  /*
   * 自作の確認ダイアログ。
   * <div class="modal" id="..."> を表示し、OK なら onOk、キャンセルなら onCancel を呼ぶ。
   * 表示／非表示は hidden 属性と aria-hidden で切り替える。
   */
  confirm: function (modalId, message, onOk, onCancel) {
    var $modal = $('#' + modalId);
    $modal.find('.modal-message').text(message);
    $modal.prop('hidden', false).attr('aria-hidden', 'false');
    $modal.find('.modal-ok').trigger('focus');

    function close() {
      $modal.prop('hidden', true).attr('aria-hidden', 'true');
      $modal.find('.modal-ok, .modal-cancel').off('.confirm');
      $(document).off('keydown.confirm');
    }
    $modal.find('.modal-ok').on('click.confirm', function () { close(); if (onOk) onOk(); });
    $modal.find('.modal-cancel').on('click.confirm', function () { close(); if (onCancel) onCancel(); });
    $(document).on('keydown.confirm', function (e) {
      if (e.key === 'Escape') { close(); if (onCancel) onCancel(); }
    });
  }
};
