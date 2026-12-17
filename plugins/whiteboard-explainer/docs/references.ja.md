# ホワイトボード動画の参考資料

- コグニティブとアンドリュー・パークによるアールエスエーの動画では、枠のない一続きの絵を描き、カメラを横へ動かして隣の絵を見せます。表情や身振り、吹き出しを持つ人物が場面の中に登場することを動画で確認しました。短い手書き文字を絵の脇に置き、橙や赤で要点を示し、地図や建物、段差で考え方を伝えます。[教育の考え方](https://www.youtube.com/watch?v=zDZFcDGpL4U)・[動機づけ](https://www.youtube.com/watch?v=u6XAPnuFjJc)
- ミニットフィジックスは、画面ごとに一つの絵に絞り、×と✓で誤解と正しい形を示します。[月の描き方で起きやすい誤り](https://www.youtube.com/watch?v=yY7ZUIbWTyc)
- ビデオスクライブの資料から、カメラの比率を動画に合わせ、画面を横へ並べて次の段で逆向きに進む配置を採りました。縦に広げるとカメラを引くことになり字が読みにくくなります。収まらない場面は文字の大きさを保って描き直すか分け、場面ごとに手直しできるようにし、最後に全体を映します。[配置](https://help.videoscribe.co/knowledge/laying-out-your-scribe)・[カメラ](https://help.videoscribe.co/knowledge/controlling-cameras)・[手直ししやすい場面](https://blog.videoscribe.co/how-to-build-videoscribe-projects-that-are-easy-to-update-and-maintain)
- ヴィヨンドは一つの場面に主な動きを一つ置き、墨色を中心に色で要点を示します。ドゥードリーの資料からは、描く手を追い、描き終わった絵を読むための間の取り方を参照します。[白板動画のガイド](https://www.vyond.com/blog/how-to-create-whiteboard-animation/)・[描画の速さ](https://voomly.com/blog/5-doodly-whiteboard-animation-mistakes-you-might-be-making-and-how-to-fix-them)
- カーンアカデミーの解説動画とメイヤーの原則から、要点だけを書き、言葉を指す絵の近くに置き、語る時に描く構成を採りました。[カーンアカデミー](https://blog.khanacademy.org/how-khan-academy-videos-are-made-to-help-you-learn/)・[メイヤーの原則](https://www.unh.edu/teaching-learning-resource-hub/sites/default/files/media/2023-06/itow-research-based-principles-for-designing-multimedia-instruction-mayer.pdf)・[メイヤーとフィオレラの論文](https://www.sciencedirect.com/science/article/pii/S2211368121000231)
- 放送とゲーム機の画面の余白を参考に、このスキルでは各辺から約5%内側に絵や文字を置きます。[ITU-R BT.1848](https://www.itu.int/rec/R-REC-BT.1848/en)・[テレビ画面の余白](https://learn.microsoft.com/en-us/windows/desktop/DxTechArts/introduction-to-the-10-foot-experience-for-windows-game-developers)・[Xboxの配信画面の余白](https://learn.microsoft.com/en-us/gaming/gdk/docs/features/common/game-streaming/game-streaming-custom-resolution-best-practices)

- 図形や矢印に字を結び付け、矢印の両端を図形につなぎます。[Excalidrawの要素](https://github.com/excalidraw/excalidraw/blob/master/dev-docs/docs/%40excalidraw/excalidraw/api/excalidraw-element-skeleton.mdx)
- 並べる時と囲む時の間隔を数値で指定します。強調線と字の間にも余白を取ります。[Manimの配置](https://docs.manim.community/en/stable/reference/manim.mobject.mobject.Mobject.html#manim.mobject.mobject.Mobject.arrange)・[囲み](https://docs.manim.community/en/stable/reference/manim.mobject.geometry.shape_matchers.SurroundingRectangle.html)・[Rough Notation](https://roughnotation.com/)
- 日本語の字幕を表示中に読めるようにし、関係を示せる場合に絵を囲みます。[Netflixの日本語字幕ガイド](https://partnerhelp.netflixstudios.com/hc/en-us/articles/215767517-Japanese-Timed-Text-Style-Guide)・[NISTのスケッチノート](https://nvlpubs.nist.gov/nistpubs/SpecialPublications/NIST.SP.1265.pdf)

## ライブラリと道具

- [excalidraw-animate](https://github.com/dai-shi/excalidraw-animate)は図の要素を一つずつ動かします。[Excalidraw Smart Presentation](https://github.com/excalidraw-smart-presentation/excalidraw-smart-presentation.github.io)は同じキャンバス上の枠をカメラの移動先に使います。
- [Manim MovingCameraScene](https://docs.manim.community/en/stable/reference/manim.scene.moving_camera_scene.MovingCameraScene.html)は絵を置いたままカメラを移動し、拡大縮小します。
- [Remotion rough-notation](https://www.remotion.dev/docs/api#remotionrough-notation)は手描き風に要点を強調し、[Rough.js](https://roughjs.com/)は図形を手描き風に描きます。[handanim](https://github.com/subroy13/handanim)は`Python`で描く手を動かします。

## 矢印の見本で取り入れたこと

Excalidrawでは矢印の端を実際の箱に結びます。Rough.jsは揺れ、反り、線幅を別々に設定でき、穏やかな曲がりのまま手描きの線にできます。この文書のRSA AnimateとVideoScribeの記録は、絵の間で視線を導くことと、読む倍率で余白を取ることの参考にしました。線幅や矢じり、余白の寸法はこの描画エンジンで定めた目安です。
