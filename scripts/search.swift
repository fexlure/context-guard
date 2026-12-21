// Optional macOS CPU reranker. Never request downloads or send data off device.
import Foundation
import NaturalLanguage
struct Query: Decodable { let query:String; let entries:[String] }
let request = try JSONDecoder().decode(Query.self, from: FileHandle.standardInput.readDataToEndOfFile())
let lang = NLLanguageRecognizer.dominantLanguage(for:request.query) ?? .english
guard let model = NLEmbedding.sentenceEmbedding(for:lang) ?? NLEmbedding.sentenceEmbedding(for:.english),
      let q = model.vector(for: request.query) else { exit(1) }
func sim(_ text:String) -> Double {
    guard let v = model.vector(for:text) else { return 0 }
    var a=0.0, b=0.0, c=0.0
    for (x,y) in zip(q,v) { a+=x*y; b+=x*x; c+=y*y }
    return a / max(1e-12,sqrt(b*c))
}
let scores=request.entries.prefix(64).map(sim)
FileHandle.standardOutput.write(try JSONEncoder().encode(scores))
