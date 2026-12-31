/* Launcher catalog. Keep each independent game at its original path. */
window.OriginalGames = (() => {
  'use strict';
  const games = [
    { id: 'hiragana', file: 'Pokemon-hiragana.html', title: 'ポケモン ひらがな', subtitle: 'このポケモン、だーれだ？', category: 'learn', label: 'ことば', art: 'hiragana', color: 'yellow', tags: ['ひらがな', 'クイズ'], description: 'シルエットを見て、ひらがなの名前をえらぼう。', controls: '名前のボタンをタップして答えよう。正解したら「つぎの ポケモン！」へ。' },
    { id: 'katakana', file: 'Pokemon-katakana.html', title: 'ポケモン カタカナ', subtitle: 'なまえを読んで、みつけよう。', category: 'learn', label: 'ことば', art: 'katakana', color: 'mint', tags: ['カタカナ', 'クイズ'], description: 'そっくりな名前の中から、正しいカタカナをみつけよう。', controls: '名前のボタンをタップして答えよう。鳴き声もヒントになるよ。' },
    { id: 'types', file: 'Pokemon-type-quiz.html', title: 'ポケモン タイプクイズ', subtitle: 'ほのお？ みず？ でんき？', category: 'learn', label: 'クイズ', art: 'types', color: 'peach', tags: ['タイプ', 'クイズ'], description: 'ポケモンをよく見て、ぴったりのタイプを当てよう。', controls: 'タイプのボタンをタップして答えよう。2つのタイプを持つポケモンもいるよ。' },
    { id: 'typing', file: 'Pokemon-typing.html', title: 'ポケモン タイピング', subtitle: 'すきな名前で、キーのれんしゅう。', category: 'learn', label: 'タイピング', art: 'typing', color: 'lavender', tags: ['ローマ字', 'キーボード'], description: 'ポケモンの名前をローマ字で入力。少しずつ速くなろう。', controls: '表示されたローマ字をキーボードで入力しよう。半角英数に切り替えて遊んでね。' },
    { id: 'kuku', file: 'pokemon-kuku.html', title: 'ポケモンでくく！', subtitle: 'いっしょに、九九をマスター。', category: 'learn', label: 'さんすう', art: 'kuku', color: 'sky', tags: ['九九', 'かけ算'], description: 'れんしゅうする段をえらんで、かけ算にチャレンジ。', controls: 'れんしゅうしたい段をえらぼう。画面の数字ボタンで答えを入力できるよ。' },
    { id: 'clock', file: 'pokemon-clock.html', title: 'ポケモン とけい', subtitle: 'いま、なんじ？', category: 'learn', label: 'とけい', art: 'clock', color: 'yellow', tags: ['時計', 'じかん'], description: '時計の針を見ながら、時間の読み方をおぼえよう。', controls: 'ゲーム内のモードをえらんで、時計の読み方をれんしゅうしよう。' },
    { id: 'nback', file: '20261115おなじさがし.html', title: 'おなじさがし（N-Back）', subtitle: 'さっきの場所、おぼえている？', category: 'learn', label: '記憶トレーニング', art: 'brain', color: 'mint', tags: ['1人', '記憶', '脳トレ'], description: 'いくつか前の位置・見た目・鳴き声と、おなじかどうかを答えよう。', controls: '覚えるものと難しさをえらんでスタート。前とおなじときに、画面下のボタンをタップしよう。' },
    { id: 'math', file: '20261115計算トレーナー.html', title: '計算トレーナー', subtitle: 'ひとつずつ、こたえをみつけよう。', category: 'learn', label: 'さんすう', art: 'math', color: 'yellow', tags: ['1人', '四則計算', '脳トレ'], description: 'たし算・ひき算・かけ算・わり算。自分に合う難しさでれんしゅう。', controls: '計算の種類と問題数や時間をえらぼう。数字ボタンで答えを入力し、⏎で決定できるよ。' },
    { id: 'ninetiles', file: '20261115ナインタイル.html', title: 'ナインタイル', subtitle: 'ならべて、めくって、おなじかたち。', category: 'learn', label: 'パズル', art: 'tiles', color: 'lavender', tags: ['1人', '図形', '脳トレ'], description: '9枚のタイルを入れかえたり裏返したりして、お題と同じ並びにしよう。', controls: 'ドラッグでタイルを入れかえ、ダブルタップで裏返そう。「新しいお題」で次の問題へ。' },
    { id: 'rushhour', file: '20261115車パズル.html', title: '車パズル', subtitle: '赤い車の、通り道をつくろう。', category: 'learn', label: 'パズル', art: 'cars', color: 'peach', tags: ['1人', 'スライド', '脳トレ'], description: '車を前後に動かして、赤い車を出口へ。毎回ちがう問題にチャレンジ。', controls: '車をドラッグして動かそう。「一手戻す」「ヒント」も使えるよ。' },
    { id: 'kenken', file: '20261115マス計算パズル.html', title: 'マス計算パズル', subtitle: '数字と計算で、マスをうめよう。', category: 'learn', label: 'さんすうパズル', art: 'numbergrid', color: 'sky', tags: ['1人', '数字', '脳トレ'], description: '同じ行と列で数字が重ならないように、計算のヒントを使ってマスをうめよう。', controls: 'マスをタップし、下の数字で入力しよう。「設定」で盤面の大きさや計算の種類をえらべるよ。' },
    { id: 'ok-play', file: 'gomoku.html', title: 'OK PLAY', subtitle: '5つつなげる、ひらめき勝負。', category: 'board', label: 'ボードゲーム', art: 'board', color: 'peach', tags: ['2〜4人', '五目ならべ'], description: '自分の色のタイルを5つ並べよう。みんなでじっくり対戦。', controls: '2〜4人をえらんでスタート。タイルを置いて自分の色を5つつなげよう。UNDOで一手戻せるよ。' },
    { id: 'blokus', file: 'blokus.html', title: 'CORNER BLOCKS', subtitle: '角から、広がる。ブロックス風ゲーム。', category: 'board', label: 'ブロック陣取り', art: 'blocks', color: 'sky', tags: ['1〜4人', 'CPU対戦'], description: 'ブロックス風の陣取り。21種類のピースを角でつなごう。', controls: 'ピースを選び、回転・裏返しをして配置。1〜4人とCPUで遊べます。' },
    { id: 'onim', file: 'onim.html', title: '森のオニム', subtitle: 'ひいて、はじいて、スターをねらえ！', category: 'board', label: 'おはじき対戦', art: 'onim', color: 'mint', tags: ['1〜2人', 'CPU対戦', 'タブレット'], description: '赤と青に分かれて対戦。自分の色をぜんぶ入れたら、最後は黄色のスター！', controls: '白いチップを引いて、はなそう。友だちとも、コンピューターとも対戦できるよ。' },
    { id: 'mancala', file: 'mancala.html', title: 'マンカラ', subtitle: 'ころころ、石をめぐらせよう。', category: 'board', label: 'ボードゲーム', art: 'mancala', color: 'lavender', tags: ['2人', '対戦'], description: '石を順番に配って、自分のゴールに集めるボードゲーム。', controls: '自分の側の穴をえらぶと、石を順番に配れるよ。ゴールにたくさん石を集めよう。' },
    { id: 'cooking', file: '20261115おりょうり.html', title: 'おりょうりカードゲーム', subtitle: 'ざいりょうをあつめて、いただきます。', category: 'board', label: 'カードゲーム', art: 'cooking', color: 'yellow', tags: ['1人', 'CPU対戦'], description: 'ざいりょうを6つ集めてレシピを完成。どうぶつたちとカードでおりょうり。', controls: '山札をタップして引き、いらない手札を1枚捨てます。ほしい捨て札は「レシピ！」でもらおう。' },
    { id: 'dicebook', file: '20261231ダイス作戦ノート.html', title: 'ダイス作戦ノート', subtitle: 'マークをそろえて、ワザをきめよう！', category: 'board', label: 'ダイス対戦', art: 'dicebook', color: 'mint', tags: ['1〜2人', 'CPU対戦', 'プラコロ'], description: 'ダイスの仲間が対決！ 23セット・207ワザの非公式バトル。CPUと遊ぶか、2人で交代して遊ぼう。', controls: 'おすすめ4枚でスタート。ワザはふるまで何度でもえらび直せるよ。「？」で効果を見て、結果を見たら「つぎへ」。音は上のスピーカーでオンにできます。' },
    { id: 'space', file: 'space-shooter.html', title: 'SPACE SHOOTERS', subtitle: '宇宙をまもる、きみの出番。', category: 'action', label: 'シューティング', art: 'space', color: 'night', tags: ['1人', 'アクション'], description: '宇宙船を動かしてエイリアンを撃退。ハイスコアをねらおう。', controls: 'START MISSIONで開始。左右キーで移動、スペースキーで発射。画面下の移動・FIREボタンでも遊べるよ。' },
    { id: 'mirogue', file: 'mirogue.html', title: 'mirogue', subtitle: '一歩ずつ、ダンジョンの奥へ。', category: 'action', label: 'ダンジョン', art: 'dungeon', color: 'forest', tags: ['1人', 'ローグライク'], description: '道具を集め、敵と戦う。何が待っているかは進んでから。', controls: '画面のテンキーで移動。「決定」で拾う・階段、「地図」でマップを確認できるよ。' },
    { id: 'guitar', file: 'virtual-guitar.html', title: 'バーチャルギター', subtitle: 'ブラウザが、きみの楽器に。', category: 'music', label: '音楽', art: 'guitar', color: 'peach', tags: ['楽器', '音であそぶ'], description: '弦を鳴らしてコードを奏でよう。気軽にギター体験。', controls: '最初に画面をタップして音を有効にしよう。弦をタップしたり、設定でコードを変えたりできるよ。' }
  ];
  const categories = { learn: 'ポケモンでまなぶ', board: 'ボードゲーム', action: 'アクション', music: '音楽' };
  const memory = {};
  const storage = {
    read(key, fallback) {
      try { return JSON.parse(localStorage.getItem('original-games:' + key)) ?? fallback; }
      catch { return memory[key] ?? fallback; }
    },
    write(key, value) {
      memory[key] = value;
      try { localStorage.setItem('original-games:' + key, JSON.stringify(value)); } catch { /* Browsing still works without storage. */ }
    }
  };
  const favorites = () => {
    const ids = storage.read('favorites', []);
    return Array.isArray(ids) ? ids.filter(id => games.some(game => game.id === id)) : [];
  };
  function toggleFavorite(id) {
    const ids = favorites();
    const next = ids.includes(id) ? ids.filter(item => item !== id) : [...ids, id];
    storage.write('favorites', next);
    return next.includes(id);
  }
  return Object.freeze({ games, categories, storage, favorites, toggleFavorite, gameUrl: id => games.find(game => game.id === id)?.file });
})();
