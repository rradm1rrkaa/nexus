/* Nexus — пересылка сообщения в другие диалоги (контакты и групповые чаты текущего направления). */
(function (N) {
  'use strict';

  N.ui.openForward = function (fromId, msgId) {
    var picked = {}, q = '', all = [];

    function listHtml() {
      var ql = q.trim().toLowerCase();
      var items = all.filter(function (d) { return d.id !== fromId && (!ql || d.name.toLowerCase().indexOf(ql) !== -1 || (d.group || '').toLowerCase() === ql); });
      if (!items.length) return '<div class="pick-empty">Никого не нашли</div>';
      return items.map(function (d) {
        var on = !!picked[d.id];
        return '<label class="pick-row' + (on ? ' is-on' : '') + '"><input type="checkbox" data-id="' + d.id + '"' + (on ? ' checked' : '') + '>' +
          '<span class="check-row__box">' + N.icon('check', 14) + '</span>' +
          '<span class="av-wrap">' + (d.kind === 'group' ? '<span class="avatar avatar--group" style="--s:34px">' + N.icon('usersRound', 17) + '</span>' : N.avatar(d.name, 34)) + N.channels.badge(d.channel, 10) + '</span>' +
          '<span class="pick-row__body"><span class="pick-row__name">' + N.highlight(d.name, q) + '</span><span class="pick-row__sub">' +
          N.esc(d.kind === 'group' ? 'Группа · ' + N.channels.title(d.channel) : (d.role === 'parent' ? 'Родитель' : 'Студент') + (d.group ? ' · ' + d.group : '')) + '</span></span></label>';
      }).join('');
    }
    function count() { return Object.keys(picked).filter(function (k) { return picked[k]; }).length; }
    function foot() {
      var n = count();
      return '<span class="modal__foot-note">' + (n ? 'Выбрано: ' + n : 'Выберите получателей') + '</span>' +
        '<button type="button" class="btn btn--ghost" data-action="modal-close">Отмена</button>' +
        '<button type="button" class="btn btn--primary" data-action="fwd-send"' + (n ? '' : ' disabled') + '>' + N.icon('forward', 16) + 'Переслать' + (n ? ' (' + n + ')' : '') + '</button>';
    }

    N.api.getDialogs({ direction: N.app.ui.direction }).then(function (list) {
      all = list;
      N.modal.open({
        title: 'Переслать сообщение', icon: 'forward', size: 'md',
        html: '<div class="pop-search pop-search--modal">' + N.icon('search', 16) + '<input type="text" class="pop-search__input" data-role="fwd-q" placeholder="Поиск по имени или учебной группе" aria-label="Поиск" autofocus></div>' +
          '<div class="pick-list" data-role="fwd-list">' + listHtml() + '</div>',
        foot: foot(),
        onInput: function (e, h) {
          if (e.target.dataset.role === 'fwd-q') { q = e.target.value; N.$('[data-role="fwd-list"]', h.el).innerHTML = listHtml(); }
        },
        onChange: function (e, h) {
          var id = e.target.dataset.id; if (!id) return;
          picked[id] = e.target.checked;
          e.target.closest('.pick-row').classList.toggle('is-on', e.target.checked);
          h.setFoot(foot());
        },
        onAction: function (a, t, e, h) {
          if (a !== 'fwd-send') return;
          var ids = Object.keys(picked).filter(function (k) { return picked[k]; });
          N.api.forwardMessage(fromId, msgId, ids).then(function (n) {
            h.close();
            N.toast.info('Переслано: ' + n + ' ' + N.plural(n, 'диалог', 'диалога', 'диалогов'), 'forward', ids.length === 1 ? 'Нажмите, чтобы открыть чат' : '', ids.length === 1 ? function () { N.app.openDialog(ids[0]); } : null);
          });
        }
      });
    });
  };
})(window.Nexus);
