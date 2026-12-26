update items set max_attempts = 3
where max_attempts is null
  and type in ('gap-fill','gap-fill-word-box','dropdown','numeric','true-false',
               'matching','sort','reorder','label-pictures','test')
  and (type <> 'test' or payload -> 'unchecked' is distinct from 'true'::jsonb);
